import { ArrowRight, Clock3 } from "lucide-react";
import { StatusBadge } from "@magnisale/ui";
import { formatDate, readingMinutes, type PostMeta, type Tag } from "../blog/meta";
import { blog } from "../content/site";
import { blogPath, postPath, tagPath } from "../routes";

export function PostDetails({ post }: { post: PostMeta }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-small font-medium text-fg-muted">
      <time dateTime={post.date}>{formatDate(post.date)}</time>
      <span className="inline-flex items-center gap-1">
        <Clock3 size={16} strokeWidth={1.75} aria-hidden="true" />
        {blog.readTime(readingMinutes(post))}
      </span>
      {post.draft && <StatusBadge status="warning">{blog.draft}</StatusBadge>}
    </div>
  );
}

type TagProps = { tags: Tag[]; current?: string; filter?: boolean; compact?: boolean };

export function TagLinks({ tags, current, filter, compact = false }: TagProps) {
  if (tags.length === 0) return null;
  const linkClass = compact
    ? "relative inline-flex min-h-11 items-center text-small font-semibold text-action underline-offset-4 hover:underline"
    : "inline-flex min-h-11 items-center rounded-pill border border-line-control bg-surface px-4 text-ui font-medium transition-colors hover:border-action aria-[current]:border-action aria-[current]:bg-action-tint aria-[current]:text-action";
  return (
    <ul className={`flex flex-wrap ${compact ? "gap-x-4" : "gap-2"}`}>
      {filter && (
        <li>
          <a href={blogPath} aria-current={current ? undefined : "page"} className={linkClass}>
            {blog.allPosts}
          </a>
        </li>
      )}
      {tags.map((tag) => (
        <li key={tag.slug} className="min-w-0 [overflow-wrap:anywhere]">
          <a
            href={tagPath(tag.slug)}
            aria-current={current === tag.slug ? "page" : undefined}
            className={linkClass}
          >
            {tag.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

// The title's link covers the card. Topic links alone sit above it.
export function PostCard({ post, featured = false }: { post: PostMeta; featured?: boolean }) {
  const image = featured && post.shareImage;
  return (
    <article className={`card group relative grid h-full ${image ? "md:grid-cols-[5fr_7fr]" : ""}`}>
      {image && (
        <div className="relative aspect-video md:aspect-auto">
          <img
            src={image.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full rounded-t-lg bg-surface-subtle object-cover md:rounded-r-none md:rounded-l-lg"
          />
        </div>
      )}
      <div className={`flex min-w-0 max-w-[48rem] flex-col items-start gap-3 p-5 [overflow-wrap:anywhere] sm:p-6 ${featured ? "lg:p-10" : ""}`}>
        <PostDetails post={post} />
        <h2 className={featured ? "t-h2" : "t-h3"}>
          <a
            href={postPath(post.slug)}
            className="transition-colors after:absolute after:inset-0 after:rounded-lg hover:text-action focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
          >
            {post.title}
          </a>
        </h2>
        <p className="text-fg-muted">{post.description}</p>
        <TagLinks tags={post.tags} compact />
        <span aria-hidden="true" className="mt-auto flex items-center gap-2 pt-2 font-semibold text-action">
          {blog.readPost}
          <ArrowRight size={18} strokeWidth={1.75} className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
        </span>
      </div>
    </article>
  );
}
