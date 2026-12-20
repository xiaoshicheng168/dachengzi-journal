import { profile } from "./content/profile";
import { articles } from "./content/articles";
import { siteUrl, siteDescription, authorName } from "./content/site";
import { primaryModules } from "./content/modules";
import HomePage from "./home/HomePage";

function formatCnDate(date: string): string {
  const [year, month, day] = date.split(".");
  return month && day ? `${Number(month)} 月 ${Number(day)} 日` : date;
}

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

  const story = articles.find((a) => a.slug === "what-i-learned-at-cpu");
  const featured = articles.find((a) => a.slug === "pharma-review-with-ai");

  const modules = primaryModules.map((item) => ({
    key: item.key,
    name: item.name,
    en: item.en,
    copy: item.copy,
  }));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />
      <HomePage
        storySlug={story?.slug ?? "what-i-learned-at-cpu"}
        featured={
          featured
            ? {
                slug: featured.slug,
                title: featured.title,
                summary: featured.summary,
                label: featured.category,
                date: formatCnDate(featured.date),
              }
            : { slug: "", title: "", summary: "", label: "", date: "" }
        }
        modules={modules}
        email={profile.email}
        wechat={profile.wechat}
      />
    </>
  );
}
