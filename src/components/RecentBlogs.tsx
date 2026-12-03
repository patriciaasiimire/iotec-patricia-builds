import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import BlogCard, {type BlogCardData} from "./BlogCard";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useNavigate } from "@/navigation/RouterContext";
import { PATHS } from "@/navigation/paths";

const POSTS_PER_PAGE = 3;
const ALL = "All";

function RecentBlogs() {
    const blogQuery = useQuery(api.blogs.listPublished, {});
    const blogs = blogQuery ?? [];
    // blogQuery is the actual result and is undefined while loading.
    // blogs gives your calculations an array to work with—even during loading.

    const navigate = useNavigate();
    const [activeCategory, setActiveCategory] = useState(ALL);
    const [currentPage, setCurrentPage] = useState(1);

    // Derive the tab list from the data itself - add a category in
    // blogs.ts and it automatically becomes a tab here.
    const categories = useMemo(
        () => [ALL, ...Array.from(new Set(blogs.map((b) => b.category)))],
        [blogs]
    );

    // Compute the visible list from state - never store it in state.
    const filteredBlogs = useMemo(
        () =>
            activeCategory === ALL
                ? blogs
                : blogs.filter((b) => b.category === activeCategory),
        [activeCategory, blogs]
    );

    const totalPages = Math.ceil(filteredBlogs.length / POSTS_PER_PAGE);

    // If a filter shrinks the list, don't get stranded on an empty page
    const safePage = totalPages === 0 ? 1 : Math.min(currentPage, totalPages);
    const currentPageLabel = String(totalPages === 0 ? 0 : safePage).padStart(2, "0");
    const totalPagesLabel = String(totalPages).padStart(2, "0");
    const pageBlogs = filteredBlogs.slice(
        (safePage - 1) * POSTS_PER_PAGE,
        safePage * POSTS_PER_PAGE
    );

    const handleCategoryClick = (category: string) => {
        setActiveCategory(category);
        setCurrentPage(1); // a new filter always starts on page 1
    };

    const handleRead = (blog: BlogCardData) => {
        navigate(`${PATHS.BLOG_DETAILS}?id=${blog._id}`);
    };

    return (
        <section className="mx-auto w-full max-w-5xl px-6 pb-20">
            <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="shrink-0">
                    <div className="mb-1.5 flex items-center gap-2">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-[#9a4337]" />
                        <span className="text-[10px] font-medium tracking-[0.16em] text-[#9a4337] uppercase">
                            From the archive
                        </span>
                    </div>
                    <h2 className="font-serif text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
                        Recent Blogs
                    </h2>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:justify-end">
                    <div
                        role="group"
                        aria-label="Filter blogs by category"
                        className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-white p-1"
                    >
                        {categories.map((category) => (
                            <button
                                key={category}
                                type="button"
                                aria-pressed={category === activeCategory}
                                onClick={() => handleCategoryClick(category)}
                                className={`shrink-0 rounded-md px-2.5 py-1.5 text-[10px] font-medium transition-colors ${
                                    category === activeCategory
                                        ? "bg-primary text-primary-foreground"
                                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                }`}
                            >
                                {category}
                            </button>
                        ))}
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                        <span className="min-w-[3.5rem] text-center text-[10px] tabular-nums text-muted-foreground">
                            {currentPageLabel} / {totalPagesLabel}
                        </span>
                        <button
                            type="button"
                            aria-label="Previous blog page"
                            onClick={() => setCurrentPage((page) => Math.max(page - 1, 1))}
                            disabled={totalPages === 0 || safePage === 1}
                            className="flex size-8 items-center justify-center rounded-md border border-border text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronLeft aria-hidden="true" className="size-4" />
                        </button>
                        <button
                            type="button"
                            aria-label="Next blog page"
                            onClick={() => setCurrentPage((page) => Math.min(page + 1, totalPages))}
                            disabled={totalPages === 0 || safePage === totalPages}
                            className="flex size-8 items-center justify-center rounded-md border border-border text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronRight aria-hidden="true" className="size-4" />
                        </button>
                    </div>
                </div>
            </div>

            {blogQuery === undefined ? (
                <p className="text-sm text-[#78716c] py-12 text-center">
                    Loading blogs
                </p>
            ) : pageBlogs.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {pageBlogs.map((blog) => (
                        <BlogCard key={blog._id} blog={blog} onRead={handleRead}/>
                    ))}
                </div>
            ) : (
                <p className="text-sm text-[#78716c] py-12 text-center">
                    No blogs in this category yet.
                </p>
            )}

        </section>
    );
}

export default RecentBlogs;