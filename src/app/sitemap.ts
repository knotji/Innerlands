import type { MetadataRoute } from "next";
import { results } from "@/data/quiz";

import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const resultPages = Object.keys(results).map((id) => ({
    url: `${siteUrl}/result/${id}`,
    changeFrequency: "monthly" as const,
    priority: 0.8
  }));

  return [
    {
      url: siteUrl,
      changeFrequency: "monthly" as const,
      priority: 1
    },
    { url: `${siteUrl}/about`, changeFrequency: "yearly" as const, priority: 0.5 },
    ...resultPages
  ];
}
