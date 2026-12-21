import { siteName } from "../../content/site";
import Link from "next/link";
import { practice } from "../../share/cards";
import { methodSlug } from "../../content/study";
import { articleUrl } from "../../home/shared";
import { getArticle } from "../../content/articles";
import VisitSteps from "../../home/VisitSteps";
import Share from "../../share/Share";

export const metadata = {
  title: practice.title,
  description: practice.summary,
  alternates: { canonical: practice.path },
};

export default function VisitReview() {
  const method = getArticle(methodSlug);
  return <div className="study">
    <main className="work-detail">
      <header>
        <Link href="/#do">{siteName} · 回到书房</Link>
        <Share card={practice} />
      </header>
      <div className="detail-intro">
        <span className="kicker">实践案例　·　{practice.category}</span>
        <h1>{practice.title}</h1>
        <p>{practice.summary}</p>
      </div>
      <VisitSteps />
      {method && <Link className="detail-more" href={articleUrl(method.slug)}>阅读复盘方法　↗</Link>}
    </main>
  </div>;
}
