import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/dashboard/", "/attempts/", "/admin/"],
      },
    ],
    sitemap: "https://dpdns.org/sitemap.xml",
    host: "https://dpdns.org",
  };
}
