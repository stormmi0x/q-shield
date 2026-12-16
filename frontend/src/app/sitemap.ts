import type { MetadataRoute } from "next";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "https://q-shield-nine.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const routes: Array<{
    path: string;
    priority: number;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  }> = [
    { path: "", priority: 1.0, changeFrequency: "daily" },
    { path: "/leaderboard", priority: 0.9, changeFrequency: "daily" },
    { path: "/batch", priority: 0.85, changeFrequency: "weekly" },
    { path: "/simulator", priority: 0.85, changeFrequency: "weekly" },
    { path: "/chains", priority: 0.85, changeFrequency: "weekly" },
    { path: "/lab", priority: 0.85, changeFrequency: "weekly" },
    { path: "/library", priority: 0.8, changeFrequency: "weekly" },
  ];

  return routes.map((route) => ({
    url: `${SITE_URL}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
