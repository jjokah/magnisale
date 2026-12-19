import { ArrowLeft, ArrowRight, ArrowUp, ChevronDown, List } from "lucide-react";
import { Button } from "@magnisale/ui";
import { PostDetails, TagLinks } from "../PostCard";
import type { PostMeta } from "../../blog/meta";
import { blog, cta } from "../../content/site";
import { blogPath } from "../../routes";

function Contents({ headings }: Pick<PostMeta, "headings">) {
  const links = (
    <ol className="mt-3 border-l border-line">
      {headings.map(({ id, label }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            className="-ml-px flex min-h-11 items-center border-l-2 border-transparent px-4 py-2 text-small font-medium text-ink-600 [overflow-wrap:anywhere] hover:border-action hover:bg-action-tint hover:text-action"
          >
            {label}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <nav
      aria-label={blog.contents}
      className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto lg:p-1"
    >
      <details className="faq group rounded-md border border-line bg-surface-subtle px-4 open:pb-4 lg:hidden">
        <summary className="flex min-h-12 items-center gap-2 font-semibold">
          <List size={20} strokeWidth={1.75} aria-hidden="true" className="text-action" />
          {blog.contents}
          <ChevronDown size={18} strokeWidth={1.75} aria-hidden="true" className="ml-auto group-open:rotate-180" />
        </summary>
        {links}
      </details>
      <div className="hidden lg:block">
        <p className="t-eyebrow text-action">{blog.contents}</p>
        {links}
      </div>
    </nav>
  );
}

export function BlogPost({ post, html }: { post: PostMeta; html: string }) {
  const showContents = post.headings.length >= 3;
  const width = showContents ? "lg:max-w-[63rem]" : "";

  return (
    <article>
      <header id="top" className="hero border-b border-line">
        <div className="wrap py-8 lg:py-12">
          <div className={`mx-auto max-w-[42rem] ${width}`}>
            <div className="reveal flex max-w-[46rem] flex-col items-start gap-4 [overflow-wrap:anywhere]">
              <a href={blogPath} className="link link-back min-h-11">
                <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
                {blog.allPosts}
              </a>
              <PostDetails post={post} />
              <h1 className="t-h1">{post.title}</h1>
              <p className="t-lede">{post.description}</p>
              <TagLinks tags={post.tags} />
            </div>
          </div>
        </div>
      </header>

      <div className="wrap pt-8 pb-16 lg:pt-12 lg:pb-24">
        <div
          className={`mx-auto grid max-w-[42rem] items-start gap-6 ${width} ${showContents ? "lg:grid-cols-[minmax(0,42rem)_minmax(0,1fr)] lg:gap-12" : ""}`}
        >
          {showContents && <Contents headings={post.headings} />}
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
            <div className="mt-10 flex flex-wrap justify-between gap-3 border-t border-line pt-3">
              <a href={blogPath} className="link link-back min-h-11">
                <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
                {blog.allPosts}
              </a>
              <a href="#top" className="inline-flex min-h-11 items-center gap-2 font-semibold text-action hover:text-action-hover">
                {blog.backToTop}
                <ArrowUp size={18} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>

            <aside id="post-cta" className="card mt-10 flex flex-col items-start gap-4 p-5 sm:p-8">
              <h2 className="t-h3">{blog.cta.title}</h2>
              <p className="text-fg-muted">{blog.cta.body}</p>
              <Button href={cta.href} className="px-4">
                {cta.label}
                <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </aside>
          </div>
        </div>
      </div>
    </article>
  );
}
