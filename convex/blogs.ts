import {mutation, query} from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
// query reads data,
// mutation writes data,
// getAuthUserId identifies the signed-in browser session.

import { v } from "convex/values";

const READING_SPEED_WORDS_PER_MINUTE = 200;

const calculateReadTimeMinutes = (content: string[]) => {
    const wordCount = content
        .join(" ")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .length;

    return Math.max(1, Math.ceil(wordCount / READING_SPEED_WORDS_PER_MINUTE));
};

const validateBlogPricing = (isFree: boolean, priceAmount: number, currency: string) => {
    if (isFree && priceAmount !== 0) {
        throw new Error("Free blogs must have a zero price");
    }

    if (
        !isFree &&
        (currency !== "ITX" ||
            !Number.isSafeInteger(priceAmount) ||
            priceAmount < 500 ||
            priceAmount > 1_000_000_000)
    ) {
        throw new Error(
            "Paid blogs must use an ITX price between 500 and 1,000,000,000",
        );
    }
};

export const listPublished = query({
    args:{},
    returns: v.array(
        v.object({
            _id: v.id("blogs"),
            title: v.string(),
            description: v.string(),
            category: v.string(),
            publishedAt: v.optional(v.number()),
            coverImageUrl: v.union(v.string(), v.null()),
            readTimeMinutes: v.number(),
            priceAmount: v.number(),
            currency: v.string(),
            isFree: v.boolean(),
        }),
    ),
//     This is the database-reading part of your query. In your current blogs.ts, it belongs inside the listPublished query’s configuration, alongside args and returns.

// handler: async (ctx) => { ... } is the function Convex runs when the frontend asks for this query. ctx is the context Convex provides; here, it gives the function access to the database.
// ctx.db.query("blogs") starts a read from the blogs table.
// .withIndex("by_status_and_publishedAt", ...) tells Convex to use the index you defined in schema.ts, rather than searching the whole table.
// q.eq("status", "published") narrows the results to published blogs.
// .order("desc") sorts them from newest publication time to oldest.
// .take(50) returns at most 50 blogs, so the query stays bounded.
// await waits for Convex to finish reading before assigning the results to blogs.

// Think of a database table as a large stack of papers. Without an index, finding every published blog may mean checking each paper one by one. An index is like an organized lookup list: it helps the database jump to records that match certain fields.

// In your case, the index on status and publishedAt helps Convex find blogs where the status is "published" and return the newest ones first. That’s why the query can use .withIndex(...) and then .order("desc").

// Indexes have a tradeoff: they make matching reads faster, but take extra storage and need updating when documents change. So add them for the kinds of searches and sorting your app actually does—not for every field. An index also doesn’t create blogs or guarantee that a field’s values are unique.
    handler: async(ctx) => {
        const blogs = await ctx.db
            .query("blogs")
            .withIndex("by_status_and_publishedAt", (q) =>
                q.eq("status", "published"),
            )
            .order("desc")
            .take(50);
        
        
//         This is the transformation-and-return step of the query:

// blogs.map(...) goes through each of the published blog documents fetched just before this.
// For each blog, it builds a new, smaller object with the fields the blog cards need.
// ctx.storage.getUrl(blog.coverImageId) turns the stored image ID into a URL the page can display. It may return null if the image isn’t available.
// Because getting each URL is asynchronous, map produces a list of promises. Promise.all(...) waits for them all and gives you an array of finished blog-card objects.
// return sends that array back to whoever called the query. The code leaves out the full content, which is important for your future paywall.
// Where we are: the query is being built to fetch published documents, prepare card-ready data, and return it to the frontend. After that, we’ll add blog data to Convex and connect RecentBlogs to this query.
        return await Promise.all(
            blogs.map(async(blog) => ({
                _id: blog._id,
                title: blog.title,
                description: blog.description,
                category: blog.category,
                publishedAt: blog.publishedAt,
                coverImageUrl: await ctx.storage.getUrl(blog.coverImageId),
                readTimeMinutes: calculateReadTimeMinutes(blog.content),
                priceAmount: blog.priceAmount,
                currency: blog.currency,
                isFree: blog.isFree,
            })),
        );
    },
});
// A few important ideas in that function above:
// args: {} means the query doesn’t need any input.
// returns describes the result’s shape, so Convex can validate it.
// withIndex(...) uses the index you just added to select published blogs; take(50) keeps the result bounded.
// coverImageUrl is generated from the stored image ID. It can be null if the image is unavailable.
// The query deliberately leaves out content. Since you plan to add a paywall, don’t send paid article text to every visitor in the public list response.

export const listAdminBlogs = query({
//     The first check asks who is signed in; the next checks whether that person is an admin. Hiding this list in React isn’t enough—the backend must protect it too.
// .take(100) puts a limit on the list, so it won’t try to load an unlimited number of blogs.
// coverImageId is the permanent Storage ID; coverImageUrl is the displayable image link.
// The returns validator describes the exact shape the browser is allowed to receive. We return the article content here because this query is only for an admin.
// This query reads the database. It doesn’t create or modify any blog.
    args: {},
    returns: v.array(
        v.object({
            _id: v.id("blogs"),
            title: v.string(),
            description: v.string(),
            content: v.array(v.string()),
            richContentHtml: v.union(v.string(), v.null()),
            category: v.string(),
            status: v.union(
                v.literal("draft"),
                v.literal("published"),
                v.literal("archived"),
            ),
            publishedAt: v.optional(v.number()),
            createdAt: v.number(),
            coverImageId: v.id("_storage"),
            coverImageUrl: v.union(
                v.string(),
                v.null()
            ),
            readTimeMinutes: v.number(),
            priceAmount: v.number(),
            currency: v.string(),
            isFree: v.boolean(),
        }),
    ),
    handler: async (ctx) => {
        const userId = await getAuthUserId(ctx);

        if (userId === null) {
            throw new Error("Not signed in");;
            
        }

        const user = await ctx.db.get(userId);

        if (!user || user.isAdmin !== true) {
            throw new Error("Not authorized");
            
        }

        const blogs = await ctx.db.query("blogs").order("desc").take(100);

        return await Promise.all(
            blogs.map(async (blog) =>({
                _id: blog._id,
                title: blog.title,
                description: blog.description,
                content: blog.content,
                richContentHtml: blog.richContentHtml ?? null,
                category: blog.category,
                status: blog.status,
                publishedAt: blog.publishedAt,
                createdAt: blog._creationTime,
                coverImageId: blog.coverImageId,
                coverImageUrl: await ctx.storage.getUrl(blog.coverImageId),
                readTimeMinutes: calculateReadTimeMinutes(blog.content),
                priceAmount: blog.priceAmount,
                currency: blog.currency,
                isFree: blog.isFree,
            })),
        );
    },
});

export const getPublishedById = query({
    args: {
        id: v.id("blogs"),
    },
    returns: v.union(
        v.null(),
        v.object({
            _id: v.id("blogs"),
            title: v.string(),
            description: v.string(),
            status: v.union(
                v.literal("published"),
                v.literal("archived"),
            ),
            previewContent: v.string(),
            content: v.union(v.array(v.string()), v.null()),
            richContentHtml: v.union(v.string(), v.null()),
            category: v.string(),
            publishedAt: v.optional(v.number()),
            coverImageUrl: v.union(v.string(), v.null()),
            readTimeMinutes: v.number(),
            priceAmount: v.number(),
            currency: v.string(),
            isFree: v.boolean(),
        }),
    ),
    handler: async (ctx, args) => {
        const blog = await ctx.db.get(args.id);

        if (!blog || (blog.status !== "published" && !(blog.status === "archived" && !blog.isFree))) {
            // This allows the detail page to load for a paid archived blog, but not a draft or an archived free blog. The extra condition is deliberately nested: && means both conditions must be true; || means either condition is enough.
            return null;
        }

        return {
            _id: blog._id,
            title: blog.title,
            description: blog.description,
            status: blog.status,
            previewContent: blog.isFree
                ? ""
                : (blog.content[0] ?? "").slice(0, 240),
            content: blog.isFree && blog.status === "published" ? blog.content : null, // So even if a paid blog’s detail page is available, this public query still doesn’t return the paid article.
            richContentHtml:
                blog.isFree && blog.status === "published"
                    ? blog.richContentHtml ?? null
                    : null,
            category: blog.category,
            publishedAt: blog.publishedAt,
            coverImageUrl: await ctx.storage.getUrl(blog.coverImageId),
            readTimeMinutes: calculateReadTimeMinutes(blog.content),
            priceAmount: blog.priceAmount,
            currency: blog.currency,
            isFree: blog.isFree,
        };
    },
});

export const createBlog = mutation({
    args:{
        // values from the caller
        title: v.string(),
        description: v.string(),
        content: v.array(v.string()),
        richContentHtml: v.string(),
        category: v.string(),
        status: v.union(v.literal("draft"), v.literal("published"),),
        publishedAt: v.optional(v.number()),
        coverImageId: v.id("_storage"),
        priceAmount: v.number(),
        currency: v.string(),
        isFree: v.boolean(),
    },
    returns:v.id("blogs"),
    handler: async (ctx, args) => {
        // security and write logic
        const userId = await getAuthUserId(ctx);

        // first get the signed-in user ID
        if (userId === null)
            throw new Error("Not signed in");

        // load that user:
        const user = await ctx.db.get(userId);

        if (!user || user.isAdmin !== true)
            throw new Error("Not authorized");
        // This security check happens in Convex itself,
        // so hiding the form in React cannot be used as the only protection.

        // one useful rule: a published blog should always have publishedAt
        if (args.status === "published" && args.publishedAt === undefined)
            throw new Error("Published blogs need a publication date");

        validateBlogPricing(args.isFree, args.priceAmount, args.currency);

        // insert the blog after the checks
        return await ctx.db.insert("blogs", {
            title: args.title,
            description: args.description,
            content: args.content,
            richContentHtml: args.richContentHtml,
            category: args.category,
            status: args.status,
            publishedAt: args.publishedAt,
            coverImageId: args.coverImageId,
            readTimeMinutes: calculateReadTimeMinutes(args.content),
            priceAmount: args.priceAmount,
            currency: args.currency,
            isFree: args.isFree,
        });
        // The result is the new blog’s Convex _id.

    },
});

export const updateBlog = mutation({
//     What each part means
// id: v.id("blogs") tells Convex which existing blog to update. The ID is what prevents this from creating a second blog.
// The other validators describe the editable fields. Convex checks them on the server; it doesn’t rely only on the form.
// The sign-in and admin checks repeat the same security rule as createBlog. Hiding an Edit button in the browser would not protect the mutation itself.
// ctx.db.get(args.id) confirms that the blog still exists before editing.
// publishedAt is optional because a draft doesn’t need a publication date. For a draft, passing undefined removes the old published date.
// ctx.db.patch(...) changes the listed fields on that existing record. It does not make a new record or change the blog ID.
// returns: v.null() means the mutation returns no blog data; its job is to save the changes.
    args: {
        id: v.id("blogs"),
        title: v.string(),
        description: v.string(),
        content: v.array(v.string()),
        richContentHtml: v.string(),
        category: v.string(),
        status: v.union(
            v.literal("draft"),
            v.literal("published")
        ),
        publishedAt: v.optional(v.number()),
        coverImageId: v.id("_storage"),
        priceAmount: v.number(),
        currency: v.string(),
        isFree: v.boolean(),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (userId === null) {
            throw new Error("Not signed in");            
        }

        const user = await ctx.db.get(userId);
        if (!user || user.isAdmin !== true) {
            throw new Error("Not authorized");            
        }

        const blog = await ctx.db.get(args.id);
        if (!blog) {
            throw new Error("Blog not found");            
        }

        if (args.status === "published" && args.publishedAt === undefined) {
            throw new Error("Published blogs need a publication date");            
        }

        validateBlogPricing(args.isFree, args.priceAmount, args.currency);

        await ctx.db.patch(args.id, {
            title: args.title,
            description: args.description,
            content: args.content,
            richContentHtml: args.richContentHtml,
            category: args.category,
            status: args.status,
            publishedAt: args.publishedAt,
            coverImageId: args.coverImageId,
            readTimeMinutes: calculateReadTimeMinutes(args.content),
            priceAmount: args.priceAmount,
            currency: args.currency,
            isFree: args.isFree,
        });

        return null;
    },
});

export const archiveBlog = mutation({
    args: {
        id: v.id("blogs"),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (userId === null) {
            throw new Error("Not signed in");            
        }

        const user = await ctx.db.get(userId);
        if (!user || user.isAdmin !== true) {
            throw new Error("Not authorized");            
        }

        const blog = await ctx.db.get(args.id);
        if (!blog) {
            throw new Error("Blog not found");            
        }

        if (blog.status === "archived") {
            return null;
        }

        await ctx.db.patch(args.id, {
            status: "archived",
            archivedFrom: blog.status,
        });

        return null;
    },
});

export const restoreArchivedBlog = mutation({
    args: {
        id: v.id("blogs"),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (userId === null) {
            throw new Error("Not signed in");            
        }

        const user = await ctx.db.get(userId);
        if(!user || user.isAdmin !== true) {
            throw new Error("Not authorized");            
        }

        const blog = await ctx.db.get(args.id);
        if (!blog) {
            throw new Error("Blog not found");            
        }

        if (blog.status !== "archived") {
            throw new Error("This blog is not archived");            
        }

        await ctx.db.patch(args.id, {
            status: blog.archivedFrom ?? "draft",
            archivedFrom: undefined,
        });

        return null;
    },
});

export const deleteBlog = mutation({
    args: {
        id: v.id("blogs"),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if(userId===null) {
            throw new Error("Not signed in");            
        }

        const user = await ctx.db.get(userId);
        if (!user || user.isAdmin !== true){
            throw new Error("Not authorized");            
        }

        const blog = await ctx.db.get(args.id);
        if (!blog){
            throw new Error("Blog not found");            
        }

        const linkedPurchases = await ctx.db
            .query("blogPurchases")
            .withIndex("by_blogId", (q) => q.eq("blogId", args.id))
            .take(1); // asks only whether a purchase exists
        if (linkedPurchases.length > 0){
            throw new Error("The blog has purchase records. Archive it instead.");            
        }

        const blogsUsingImage = await ctx.db
            .query("blogs")
            .withIndex("by_coverImageId", (q)=> q.eq("coverImageId", blog.coverImageId))
            .take(2); // tell whether this is the only blog using the image; if there are two, we keep the shared file.
        if (blogsUsingImage.length === 1){
            await ctx.storage.delete(blog.coverImageId);
        }

        await ctx.db.delete(args.id);
        return null;
    },
});

// blog schema requires coverImageId,
// so the form needs to upload the image to Convex Storage
// and get its ID before it can call createBlog
export const generateBlogImageUploadUrl = mutation({
    args: {},
    returns: v.string(),
    handler: async (ctx) => {
        const userId = await getAuthUserId(ctx);

        if (userId === null)
            throw new Error("Not signed in");

        const user = await ctx.db.get(userId);

        if (!user || user.isAdmin !== true)
            throw new Error("Not authorized");

        return await ctx.storage.generateUploadUrl();
    },
// args: {} says this function needs no input; it doesn’t need the image file itself.
// It repeats the sign-in and admin checks. Every public backend function that changes or enables changes must protect itself. Hiding the upload button isn’t security.
// ctx.storage.generateUploadUrl() asks Convex for a temporary URL that the browser can upload a file to.
// returns: v.string() says the function returns that URL as text.
// The browser will use the returned URL to upload the image; Convex responds with a storage ID. Then the form sends that ID to createBlog as coverImageId.
});