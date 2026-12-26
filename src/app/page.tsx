import Journey from "@/components/Journey";
import { siteName, siteSearch, siteUrl, studio } from "@/lib/site";

// The saved page always opens on the first screen. With answers in the address it waits, out of sight,
// until the journey has read them, so a refresh never flashes the wrong step.
const wait = `if (/[?&](a|world)=/.test(location.search)) document.documentElement.dataset.wait = "";`;

// Tells search engines the site's name in their own words. A "web application" entry would need ratings, and there are none to give.
const about = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteName,
  alternateName: "Innerlands",
  url: siteUrl,
  description: siteSearch,
  inLanguage: "th",
  image: `${siteUrl}/og/home`,
  publisher: { "@type": "Organization", name: studio.name, url: studio.url }
};

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: wait }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about).replace(/</g, "\\u003c") }} />
      <Journey />
    </>
  );
}
