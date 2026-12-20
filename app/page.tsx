import { profile } from "./content/profile";
import { articles } from "./content/articles";
import { siteUrl, siteDescription, authorName } from "./content/site";
import { primaryModules } from "./content/modules";
import HomePage from "./home/HomePage";

export const metadata = { alternates: { canonical: siteUrl + "/", types: { "application/rss+xml": siteUrl + "/feed.xml" } } };

export default function Home() {
  const personJsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: authorName,
    alternateName: "Dachengzi",
    url: siteUrl,
    description: siteDescription,
    email: "mailto:" + profile.email,
  };

  const catalog = articles.map(({slug, title, category, summary}) => ({slug, title, category, summary}));
  const fields = primaryModules.map(({key, name, copy}) => ({key, name, copy}));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />
      <HomePage catalog={catalog} fields={fields} />
    </>
  );
}
