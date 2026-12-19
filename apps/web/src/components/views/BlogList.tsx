import { Rss } from "lucide-react";
import { PostCard, TagLinks } from "../PostCard";
import { postsTagged, type PostMeta, type Tag } from "../../blog/meta";
import { blog } from "../../content/site";
import { blogPath } from "../../routes";

export function BlogList({ tag, posts, tags }: { tag: Tag | null; posts: PostMeta[]; tags: Tag[] }) {
  const list = tag ? postsTagged(posts, tag.slug) : posts;

  return (
    <>
      <header id="top" className="hero">
        <div className="wrap flex flex-col gap-8 py-10 lg:py-16">
          <div className="reveal flex max-w-[47.5rem] flex-col items-start gap-4 [overflow-wrap:anywhere]">
            <p className="t-eyebrow text-action">{tag ? blog.topic : blog.eyebrow}</p>
            <h1 className="t-h1">{tag ? tag.label : blog.title}</h1>
            <p className="t-lede">{tag ? blog.topicLede(tag.label) : blog.lede}</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            {tags.length > 0 && (
              <nav aria-label={blog.topics} className="min-w-0">
                <TagLinks tags={tags} current={tag?.slug} filter />
              </nav>
            )}
            <a href={`${blogPath}rss.xml`} className="link min-h-11">
              <Rss size={18} strokeWidth={1.75} aria-hidden="true" />
              {blog.rss}
            </a>
          </div>
        </div>
      </header>

      <div className="bg-surface-subtle py-10 lg:py-16">
        <ul className="wrap grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {list.map((post, index) => (
            <li key={post.slug} className="min-w-0 first:col-span-full">
              <PostCard post={post} featured={index === 0} />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
