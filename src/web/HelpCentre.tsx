import type { ReactNode } from 'react'
import type { Article } from '../shared/types.ts'
import { useApi } from './api.ts'
import { Problem, titleCase } from './ui.tsx'

/** Marks the quoted sentence, ignoring differences in capital letters. */
function mark(text: string, quote: string | null): ReactNode {
  const start = quote ? text.toLowerCase().indexOf(quote.toLowerCase()) : -1
  if (!quote || start < 0) return text
  const end = start + quote.length
  return <>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</>
}

export function ArticleBody({ article, highlight = null }: { article: Article; highlight?: string | null }) {
  return (
    <div className="article-body">
      <p>{mark(article.summary, highlight)}</p>
      <ol>{article.steps.map((step) => <li key={step}>{mark(step, highlight)}</li>)}</ol>
      <p>{mark(article.note, highlight)}</p>
    </div>
  )
}

export function HelpCentre({ id }: { id: string | undefined }) {
  const { data: articles, error } = useApi<Article[]>('/articles')
  if (error) return <Problem message={error} />
  if (!articles) return <p className="empty">Loading articles…</p>
  const selected = articles.find((article) => article.id === id) ?? articles[0]
  const categories = [...new Set(articles.map((article) => article.category))]

  return (
    <div className="help">
      <nav aria-label="Articles">
        {categories.map((category) => (
          <section key={category}>
            <h2>{titleCase(category)}</h2>
            <ul>
              {articles.filter((article) => article.category === category).map((article) => (
                <li key={article.id}>
                  <a href={`#/articles/${article.id}`} aria-current={article === selected ? 'page' : undefined}>{article.title}</a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
      {selected && (
        <article>
          <h1>{selected.title}</h1>
          <ArticleBody article={selected} />
        </article>
      )}
    </div>
  )
}
