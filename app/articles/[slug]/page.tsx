import type { Metadata } from "next";
import Share from "../../share/Share";
import { articleCard } from "../../share/cards";
import Link from "next/link";
import { notFound } from "next/navigation";
import { articles, getArticle, resolveImageSrc } from "../../content/articles";
import { siteUrl, authorName, ogImage, toISODate } from "../../content/site";

export function generateStaticParams() { return articles.map(({ slug }) => ({ slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return {};
  return {
    title: article.title,
    description: article.summary,
    alternates: { canonical: `/articles/${article.slug}/` },
    openGraph: {
      title: article.title,
      description: article.summary,
      type: "article",
      publishedTime: toISODate(article.date),
      authors: [authorName],
      images: [ogImage],
    },
    twitter: { card: "summary_large_image", title: article.title, description: article.summary, images: [ogImage.url] },
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();
  const index = articles.findIndex((item) => item.slug === slug);
  const newer = index > 0 ? articles[index - 1] : null;
  const older = index >= 0 && index < articles.length - 1 ? articles[index + 1] : null;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.summary,
    datePublished: toISODate(article.date),
    author: { "@type": "Person", name: authorName, url: siteUrl },
    image: ogImage.url,
    mainEntityOfPage: `${siteUrl}/articles/${article.slug}/`,
  };
  return (
    <main className="article-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c") }} />
      <header className="article-site-header"><Link href="/">{authorName} <small>DACHENGZI</small></Link><Link href="/articles">全部文章 ↗</Link></header>
      <article>
        <header className="article-hero"><span className="article-vertical" aria-hidden="true">{article.category}</span><p>{article.category} · {article.date}</p><h1>{article.title}</h1><div><span>{article.readingTime}</span><span>BY {authorName}</span><Share card={articleCard(article)} /></div></header>
        <p className="article-deck">{article.summary}</p>
        <div className="article-body">
          {article.blocks.map((block, index) => (
            <section key={index}>
              {block.heading && <h2>{block.heading}</h2>}
              {block.paragraphs.map((paragraph, i) => <p key={i} dangerouslySetInnerHTML={{ __html: paragraph }} />)}
              {block.list && <ul>{block.list.map((item, i) => <li key={i} dangerouslySetInnerHTML={{ __html: item }} />)}</ul>}
              {block.image && (
                <figure>
                  {/* 静态导出站点 images.unoptimized 为 true，next/image 无优化收益，使用原生 img */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={resolveImageSrc(block.image.src)} alt={block.image.alt} loading="lazy" />
                  {block.image.alt && <figcaption>{block.image.alt}</figcaption>}
                </figure>
              )}
              {block.quote && <blockquote dangerouslySetInnerHTML={{ __html: block.quote }} />}
            </section>
          ))}
        </div>
        <footer className="article-footer"><p>这是{authorName}的一篇思考手记。<br />如果它也让你想到了什么，欢迎来聊。</p><Link href="/articles">继续阅读 →</Link></footer>
        <nav className="article-nav" aria-label="文章导航">
          {older ? <Link href={`/articles/${older.slug}`} className="article-nav-older"><small>← 上一篇</small><span>{older.title}</span></Link> : <span />}
          {newer ? <Link href={`/articles/${newer.slug}`} className="article-nav-newer"><small>下一篇 →</small><span>{newer.title}</span></Link> : <span />}
        </nav>
      </article>
    </main>
  );
}
