import type { FunctionReturnType } from "convex/server";
import { Clock3 } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { PATHS } from "../navigation/paths";

export type BlogCardData =
    FunctionReturnType<typeof api.blogs.listPublished>[number];
// api.blogs.listPublished identifies your query.
// FunctionReturnType<...> asks TypeScript for the query’s result type—it doesn’t run the query.
// [number] means “one item from the array the query returns.”
// export lets another file, RecentBlogs, use this type too.

type BlogCardProps = {
    blog: BlogCardData;
    onRead: (blog: BlogCardData) => void;
};

function BlogCard({ blog, onRead }: BlogCardProps) {
    const { coverImageUrl, category, publishedAt, readTimeMinutes, currency, priceAmount, title, description, isFree = false } = blog;
    const dateLabel =
        publishedAt === undefined
            ? "Date not set"
            : new Date(publishedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
            });
    const priceLabel = isFree
            ? "Free"
            : `Paid · ${currency} ${priceAmount.toLocaleString()}`;
    const readTimeLabel = `${readTimeMinutes} min read`;
    const articleUrl = `${PATHS.BLOG_DETAILS}?id=${encodeURIComponent(blog._id)}`;

    return (
        <a
            href={articleUrl}
            aria-label={`Read ${title}`}
            onClick={(event) => {
                if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                ) {
                    return;
                }

                event.preventDefault();
                onRead(blog);
            }}
            className="group block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
            <article className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md">
                <div className="aspect-[4/3] overflow-hidden bg-muted">
                    {coverImageUrl ? (
                        <img
                            src={coverImageUrl}
                            alt=""
                            className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                    ) : (
                        <div className="size-full" aria-hidden="true" />
                    )}
                </div>

                <div className="flex flex-1 flex-col p-3">
                    <div className="mb-2 flex min-h-6 items-center justify-between gap-2">
                        <span className="line-clamp-1 rounded-full bg-secondary px-2.5 py-1 text-[10px] font-medium text-secondary-foreground">
                            {category}
                        </span>
                        <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                                isFree
                                    ? "bg-emerald-50 px-2 text-[10px] text-emerald-700"
                                    : "bg-amber-50 px-2 text-[10px] text-amber-700"
                            }`}
                        >
                            {priceLabel}
                        </span>
                    </div>

                    <div className="mb-2 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <Clock3 aria-hidden="true" className="size-3" />
                        <span>{dateLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{readTimeLabel}</span>
                    </div>

                    <h3 className="mb-2 line-clamp-2 min-h-[2.75rem] font-serif text-base font-semibold leading-snug text-foreground">
                        {title}
                    </h3>
                    <p className="line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-muted-foreground">
                        {description}
                    </p>
                </div>

                <div className="border-t border-border px-3 py-2.5">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground transition-colors group-hover:text-primary">
                        Read <span aria-hidden="true">→</span>
                    </span>
                </div>
            </article>
        </a>
    );
}

export default BlogCard;