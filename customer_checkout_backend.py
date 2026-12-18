"""
Customer Checkout Backend V2 - ULTIMATE SIZE DISAMBIGUATION
============================================================
State-of-the-art solution combining:
1. Hierarchical matching (parent-first, then size)
2. Strict size-based filtering BEFORE embedding comparison
3. Confidence penalty for ambiguous cases
4. Multi-stage verification pipeline
"""
import cv2
import torch
import numpy as np
from PIL import Image
from models.yolo.yolo_loader import model as detector
from runtime_config import device
from torchvision import transforms
import time
import json
from datetime import datetime

from models.clip import clip_loader
from models.dinov2 import dino_loader
from utils.clip_embedding import get_clip_embedding
from utils.dino_embedding import get_dino_embedding
from utils.embedding_fusion import fuse_embeddings
from utils.segmentation_crop import apply_segmentation_mask, crop_to_mask, fallback_crop_no_yolo
from utils.validation import validate_detection
from utils.load_database import load_database
from utils.color_layer import extract_color_histogram, color_similarity
from utils.shape_layer import extract_shape_features, shape_similarity, size_gate
from utils.accuracy_boost import AccuracyBooster
from utils.coin_size_estimator import (
    detect_coin, pixels_per_mm, estimate_product_real_diameter_mm,
    real_size_gate, draw_coin_overlay
)
from utils.embedding_fusion import cosine_similarity

class CheckoutCounter:
    def __init__(self):
        self.device = device
        print(f"🔧 Device: {self.device.upper()}")
        
        # Load models
        print("📦 Loading AI models...")
        self.yolo_model = detector
        
        # Load database
        self.product_ids, self.db_embeddings, self.prices, self.stocks, \
            self.color_hists, self.shape_feats, self.real_diameters, self.parent_ids = load_database()
        print(f"✅ Loaded {len(self.product_ids)} products")
        
        # Build parent group index for fast lookup
        self.parent_groups = self._build_parent_index()
        
        # Initialize booster
        self.booster = AccuracyBooster(history_size=5, emb_history_size=3)
        
        # DINO transform
        self.dino_transform = transforms.Compose([
            transforms.Resize(256),
            transforms.CenterCrop(224),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
        ])
        
        # Cart and detection tracking
        self.occupied = False
        self.empty_frames = 0
        self.cart = []
        self.last_detected_product = None
        self.last_detection_time = 0
        self.cooldown_seconds_default = 8  # For products with siblings
        self.cooldown_seconds_unique = 3   # For unique products (faster!)
        self.detection_count = {}
        self.recent_detections = []
        
        # Multi-frame voting buffer
        self.vote_buffer: dict = {}
        # ADAPTIVE voting: 3 frames for size variants, 1 frame for unique products
        self.vote_required_default = 3  # For products with siblings
        self.vote_required_unique = 1   # For products without siblings (instant!)
    
    def _build_parent_index(self):
        """Build index: parent_id -> [product_indices]"""
        groups = {}
        for idx, parent in enumerate(self.parent_ids):
            if parent:
                if parent not in groups:
                    groups[parent] = []
                groups[parent].append(idx)
        return groups
    
    def _size_based_filtering(self, query_shape, query_diameter_mm, coin_present, candidate_indices):
        """
        STAGE 1: Size-based filtering BEFORE embedding comparison
        
        Strategy:
        1. Try EXACT match (within tolerance)
        2. If no exact match, find CLOSEST match
        
        Returns: filtered_indices (products that pass size check)
        """
        if not candidate_indices:
            return []
        
        exact_matches = []
        size_distances = []  # (idx, distance) for closest matching
        
        for idx in candidate_indices:
            # Method 1: Coin-based real size (MOST ACCURATE)
            if coin_present and query_diameter_mm > 5.0 and self.real_diameters[idx] > 5.0:
                distance = abs(query_diameter_mm - self.real_diameters[idx])
                
                # Try exact match first (±10mm tolerance)
                if distance <= 10.0:
                    exact_matches.append(idx)
                else:
                    # Store for closest matching
                    size_distances.append((idx, distance))
                continue
            
            # Method 2: Frame-based size ratio (FALLBACK)
            if self.shape_feats[idx] is not None:
                query_ratio = query_shape[3]  # size_ratio
                db_ratio = self.shape_feats[idx][3]
                
                if db_ratio > 1e-4:
                    relative_diff = abs(query_ratio - db_ratio) / db_ratio
                    
                    # Try exact match first (±20% tolerance)
                    if relative_diff <= 0.20:
                        exact_matches.append(idx)
                    else:
                        # Store for closest matching
                        size_distances.append((idx, relative_diff))
                else:
                    exact_matches.append(idx)  # No data, allow
            else:
                # No size data — allow it (benefit of doubt)
                exact_matches.append(idx)
        
        # Return exact matches if found
        if exact_matches:
            return exact_matches
        
        # No exact match — return CLOSEST match
        if size_distances:
            # Sort by distance (smallest first)
            size_distances.sort(key=lambda x: x[1])
            closest_idx = size_distances[0][0]
            return [closest_idx]  # Return only the closest one
        
        return []
    
    def _hierarchical_matching(self, query_emb, query_shape, query_color, query_diameter_mm, coin_present):
        """
        STAGE 2: Hierarchical matching with size-first filtering
        
        Pipeline:
        1. Get top-K candidates by embedding similarity
        2. Group by parent_id
        3. For each parent group, filter by SIZE first
        4. Then pick best embedding match from size-filtered candidates
        
        Returns: (best_idx, confidence, message)
        """
        # Step 1: Get top-K candidates (K=5 for better coverage)
        all_sims = cosine_similarity(query_emb, self.db_embeddings)[0]
        top_k = 5
        top_indices = all_sims.argsort()[-top_k:][::-1]
        top_scores = all_sims[top_indices]
        
        # Check if best match is even reasonable
        if top_scores[0] < 0.85:
            return None, top_scores[0], "Unknown product (low similarity)"
        
        # Step 2: Group candidates by parent
        parent_candidates = {}  # parent_id -> [(idx, score), ...]
        no_parent_candidates = []  # [(idx, score), ...]
        
        for idx, score in zip(top_indices, top_scores):
            parent = self.parent_ids[idx] if idx < len(self.parent_ids) else ""
            if parent:
                if parent not in parent_candidates:
                    parent_candidates[parent] = []
                parent_candidates[parent].append((idx, score))
            else:
                no_parent_candidates.append((idx, score))
        
        # Step 3: For each parent group, apply SIZE FILTERING first
        best_idx = None
        best_score = -1.0
        best_message = ""
        
        # Process parent groups
        for parent, candidates in parent_candidates.items():
            candidate_indices = [idx for idx, _ in candidates]
            
            # SIZE FILTERING (this is the magic!)
            size_filtered = self._size_based_filtering(
                query_shape, query_diameter_mm, coin_present, candidate_indices
            )
            
            if not size_filtered:
                # No candidate passed size check in this parent group
                # This shouldn't happen with closest matching, but just in case
                if coin_present:
                    best_message = f"⚠️ Unexpected: No size match found"
                else:
                    best_message = f"⚠️ Ambiguous size - Place ₹1 coin for accurate detection"
                continue
            
            # Now pick best embedding match from size-filtered candidates
            for idx in size_filtered:
                score = float(all_sims[idx])
                
                # Add color and shape boost
                if self.color_hists[idx] is not None:
                    c_sim = color_similarity(query_color, self.color_hists[idx])
                    score += c_sim * 0.05
                
                if self.shape_feats[idx] is not None:
                    s_sim = shape_similarity(query_shape, self.shape_feats[idx])
                    score += s_sim * 0.03
                
                score = float(score)
                
                if score > best_score:
                    best_score = score
                    best_idx = idx
                    best_message = "Matched with size verification"
        
        # Process non-parent products
        if no_parent_candidates:
            for idx, score in no_parent_candidates:
                # Apply size gate for non-parent products too
                if self.shape_feats[idx] is not None:
                    if not size_gate(query_shape, self.shape_feats[idx], tolerance=0.35):
                        continue
                
                # Add boosts
                if self.color_hists[idx] is not None:
                    c_sim = color_similarity(query_color, self.color_hists[idx])
                    score += c_sim * 0.05
                
                if self.shape_feats[idx] is not None:
                    s_sim = shape_similarity(query_shape, self.shape_feats[idx])
                    score += s_sim * 0.03
                
                score = float(score)
                
                if score > best_score:
                    best_score = score
                    best_idx = idx
                    best_message = "Matched (no size variants)"
        
        # Do not let feature bonuses or nearest-size fallback override ambiguous evidence.
        if best_idx is None or all_sims[best_idx] < 0.85 or best_idx != top_indices[0]:
            return None, best_score, "Unknown or size mismatch"
        if len(top_scores)>1 and top_scores[0]-top_scores[1] < 0.015:
            return None, best_score, "Ambiguous packaging - check size manually"
        # Final threshold check
        if best_idx is not None and best_score >= 0.60:
            return best_idx, min(1.0,float(all_sims[best_idx])), best_message
        else:
            return None, best_score, best_message if best_message else "Low confidence match"
    
    def features(self, frame):
        # Run YOLO detection
        results = self.yolo_model(frame, conf=0.10, verbose=False)

        # Skip person class (0) — pick largest non-person masked object
        SKIP_CLASSES = {0}
        best_idx = None
        best_area = -1
        if results[0].masks is not None:
            boxes = results[0].boxes
            for i in range(len(results[0].masks)):
                cls = int(boxes.cls[i]) if boxes is not None else -1
                if cls in SKIP_CLASSES:
                    continue
                m = results[0].masks.data[i].cpu().numpy()
                area = m.sum()
                if area > best_area:
                    best_area = area
                    best_idx = i

        if best_idx is not None:
            mask = results[0].masks.data[best_idx].cpu().numpy()
            mask = cv2.resize(mask, (frame.shape[1], frame.shape[0]))
            clean_img, binary_mask = apply_segmentation_mask(frame, mask)
            final_crop = crop_to_mask(clean_img, mask)
        else:
            final_crop, binary_mask = fallback_crop_no_yolo(frame)
            if final_crop is None or final_crop.size == 0:
                raise ValueError("No object detected")

        if final_crop is None or final_crop.size == 0:
            raise ValueError("Invalid crop")

        # Validation
        if best_idx is not None:
            is_valid, reason = validate_detection(results, frame, final_crop, binary_mask)
            if not is_valid:
                raise ValueError(f"Invalid: {reason}")

        # Extract features
        final_crop = self.booster.brightness_normalize(final_crop)
        pil_crop = Image.fromarray(cv2.cvtColor(final_crop, cv2.COLOR_BGR2RGB))

        clip_emb = get_clip_embedding(pil_crop, clip_loader.model, clip_loader.preprocess, self.device)
        dino_tensor = self.dino_transform(pil_crop).unsqueeze(0)
        dino_emb = get_dino_embedding(dino_tensor, dino_loader.dino, self.device)
        query_emb = fuse_embeddings(clip_emb, dino_emb)
        query_emb = query_emb.astype(np.float32)

        query_color = extract_color_histogram(final_crop)
        query_shape = extract_shape_features(final_crop, binary_mask)

        # Coin detection
        coin = detect_coin(frame)
        coin_present = coin is not None
        query_diameter_mm = 0.0

        if coin_present:
            ppm = pixels_per_mm(coin[2])
            query_diameter_mm = estimate_product_real_diameter_mm(binary_mask, ppm)

        return query_emb, query_shape, query_color, query_diameter_mm, coin_present

    def detect_and_add_to_cart(self, frame):
        try:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            if gray.std() < 10 or cv2.Canny(gray, 60, 150).mean() < 0.25:
                self.empty_frames += 1
                self.vote_buffer.clear()
                if self.empty_frames >= 2:
                    self.occupied = False
                return False, None, 0, "Clear view" if not self.occupied else "Remove item"
            self.empty_frames = 0
            if self.occupied:
                return False, None, 0, "Remove item before next scan"
            if not self.product_ids:
                return False, None, 0, "Inventory empty"
            query_emb, query_shape, query_color, query_diameter_mm, coin_present = self.features(frame)
            # HIERARCHICAL MATCHING (the ultimate solution!)
            idx, score, message = self._hierarchical_matching(
                query_emb, query_shape, query_color, query_diameter_mm, coin_present
            )
            
            if idx is None:
                self.vote_buffer.clear()
                return False, None, score, message
            
            product_name = self.product_ids[idx]
            
            # ADAPTIVE VOTING: Determine required votes based on product type
            # If product has siblings (size variants) → 3 frames for safety
            # If product is unique (no siblings) → 1 frame for speed!
            matched_parent = self.parent_ids[idx] if idx < len(self.parent_ids) else ""
            has_siblings = False
            
            if matched_parent and matched_parent in self.parent_groups:
                siblings = self.parent_groups[matched_parent]
                has_siblings = len(siblings) > 1
            
            vote_required = self.vote_required_default if has_siblings else self.vote_required_unique
            
            # Multi-frame voting
            if self.vote_buffer.get("product") != product_name:
                self.vote_buffer = {"product": product_name, "count": 1, "required": vote_required}
            else:
                self.vote_buffer["count"] += 1
                self.vote_buffer["required"] = vote_required  # Update in case it changed

            if self.vote_buffer["count"] < vote_required:
                if has_siblings:
                    return False, product_name, score, f"Confirming size variant... ({self.vote_buffer['count']}/{vote_required})"
                else:
                    return False, product_name, score, f"Confirming... ({self.vote_buffer['count']}/{vote_required})"

            # Oscillation check - prevent rapid re-detection
            self.vote_buffer.clear()
            price = self.prices[idx]
            stock = self.stocks[idx]
            existing = next((i for i in self.cart if i["name"] == product_name), None)
            if stock <= (existing["quantity"] if existing else 0):
                return False, product_name, score, "OUT OF STOCK"
            self.occupied = True
            if existing:
                existing["quantity"] += 1
                return True, product_name, score, f"Added {product_name}"
            current_time = time.time()
            # Add to cart
            self.cart.append({
                'name': product_name,
                'price': price,
                'confidence': score,
                'timestamp': datetime.now().strftime('%H:%M:%S'),
                'quantity': 1
            })
            
            # Update tracking
            self.last_detected_product = product_name
            self.last_detection_time = current_time

            # Low stock warning
            warning = ""
            if stock <= 3:
                warning = f" (Only {stock} left!)"

            # Size info with match type
            size_info = ""
            if coin_present and query_diameter_mm > 5.0:
                registered_size = self.real_diameters[idx]
                if registered_size > 5.0:
                    diff = abs(query_diameter_mm - registered_size)
                    if diff <= 10.0:
                        size_info = f" [Exact: {query_diameter_mm:.1f}mm]"
                    else:
                        size_info = f" [Closest: {query_diameter_mm:.1f}mm → {registered_size:.1f}mm]"
            
            speed_info = " ⚡" if not has_siblings else ""  # Lightning bolt for instant detection
            return True, product_name, score, f"Added to cart{speed_info}{size_info}{warning}"
        
        except ValueError as e:
            self.vote_buffer.clear()
            return False, None, 0, str(e)
        except Exception as e:
            import traceback
            traceback.print_exc()
            self.vote_buffer.clear()
            return False, None, 0, "Inference failed. Check server log"
    
    def get_cart_total(self):
        """Calculate cart total"""
        return sum(item['price'] * item.get('quantity', 1) for item in self.cart)
    
    def clear_cart(self):
        """Clear cart"""
        self.cart = []
        self.occupied = False
        self.empty_frames = 0
        self.last_detected_product = None
        self.vote_buffer.clear()
        self.recent_detections.clear()
    
    def remove_last_item(self):
        """Remove last item from cart"""
        if len(self.cart) > 0:
            removed = self.cart.pop()
            self.occupied = False
            self.empty_frames = 0
            # Clear recent detections for removed item to allow re-scanning
            if removed and 'name' in removed:
                # Remove all occurrences of this product from recent detections
                self.recent_detections = [p for p in self.recent_detections if p != removed['name']]
            # Reset last detected if it was this product
            if self.last_detected_product == removed.get('name'):
                self.last_detected_product = None
                self.last_detection_time = 0
            return removed
        return None
    
    def checkout(self, customer_id=None):
        """Complete checkout and update inventory"""
        import sqlite3
        
        if len(self.cart) == 0:
            return False, "Cart is empty"
        
        from runtime_config import DB
        from contextlib import closing
        try:
            with closing(sqlite3.connect(DB)) as db, db:
                db.execute("PRAGMA foreign_keys=ON")
                db.execute("BEGIN IMMEDIATE")
                customer = None
                if customer_id is not None:
                    if type(customer_id) is not int or not 0 < customer_id < 2**63:
                        raise ValueError("Invalid customer")
                    row = db.execute("SELECT id,name,phone FROM customers WHERE id=?", (customer_id,)).fetchone()
                    if not row:
                        raise ValueError("Customer not found. Select a customer again.")
                    customer = dict(id=row[0], name=row[1], phone=row[2])
                total = sum(round(item["price"] * 100) * item["quantity"] for item in self.cart)
                bill_id, timestamp = db.execute(
                    "INSERT INTO bills(customer_id,total_paise) VALUES(?,?) RETURNING id,created_at",
                    (customer_id, total)
                ).fetchone()
                for item in self.cart:
                    name, qty, price = item["name"], item["quantity"], item["price"]
                    if qty < 1:
                        raise ValueError("Invalid quantity")
                    if item.get("manual"):
                        if db.execute("SELECT 1 FROM products WHERE product_id=?", (name,)).fetchone():
                            raise ValueError("Use the inventory price")
                    elif not db.execute("""UPDATE products SET stock=stock-?
                          WHERE product_id=? AND price=? AND stock>=?""", (qty,name,price,qty)).rowcount:
                        raise ValueError("Stock or price changed. Check inventory and rescan")
                    db.execute("""INSERT INTO sales(product_id,quantity,price_per_unit,total_amount,bill_id,sold_at)
                                  VALUES(?,?,?,?,?,?)""",(name,qty,price,round(price*100)*qty/100,bill_id,timestamp))
        except (sqlite3.Error, ValueError) as exc:
            return False, str(exc)
        bill = dict(id=bill_id, customer=customer, items=self.cart.copy(), total=total/100,
                    timestamp=timestamp.replace(" ","T")+"Z")
        self.clear_cart()
        self.reload()
        return True, bill

    def reload(self):
        (self.product_ids, self.db_embeddings, self.prices, self.stocks, self.color_hists,
         self.shape_feats, self.real_diameters, self.parent_ids) = load_database()
        self.parent_groups = self._build_parent_index()
        self.occupied = False
        self.empty_frames = 0
        self.booster.reset()
        self.vote_buffer.clear()
