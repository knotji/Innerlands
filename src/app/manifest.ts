import type { MetadataRoute } from "next";
import { siteDescription, siteName } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  const icon = (name: string, purpose: "any" | "maskable") =>
    [192, 512].map((size) => ({
      src: `/icons/${name}-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
      purpose
    }));
  const screen = (name: string, sizes: string, form_factor: "narrow" | "wide", label: string) => ({
    src: `/screens/${name}.jpg`,
    sizes,
    type: "image/jpeg",
    form_factor,
    label
  });
  return {
    id: "/",
    name: siteName,
    short_name: siteName,
    description: siteDescription,
    lang: "th",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#1f3640",
    background_color: "#15211f",
    categories: ["lifestyle", "health"],
    icons: [...icon("icon", "any"), ...icon("maskable", "maskable")],
    screenshots: [
      screen("start", "780x1688", "narrow", "เริ่มออกเดิน"),
      screen("question", "780x1688", "narrow", "เลือกทางที่ใจอยากไป"),
      screen("world", "780x1688", "narrow", "โลกข้างในของคุณ"),
      screen("wide", "1280x800", "wide", "โลกข้างในของคุณ")
    ]
  };
}
