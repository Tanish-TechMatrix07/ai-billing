import localFont from "next/font/local";
import "./globals.css";
const display = localFont({
  src: "../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--display",
});
const body = localFont({
  src: "../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  weight: "100 1000",
  variable: "--body",
});
export const metadata = {
  title: "VisionCart",
  description: "Store inventory and billing",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={display.variable + " " + body.variable}>
      <body>{children}</body>
    </html>
  );
}
