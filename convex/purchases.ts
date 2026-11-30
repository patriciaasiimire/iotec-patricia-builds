// This public mutation will accept only a blog ID. This is a guest checkout, the reader doesnt have to sign in
// the browser won’t get to choose who is buying or how much the blog costs.

import { ConvexError, v } from "convex/values";
import { env, mutation } from "./_generated/server";

export const createPendingBlogPurchase = mutation({
    args: {
        blogId: v.id("blogs"),
        buyerEmail: v.string(),
    },
    returns: v.object({
        purchaseId: v.id("blogPurchases"),
        externalId: v.string(),
        amount: v.number(),
        currency: v.literal("ITX"),
    }),
    handler: async (ctx, args) => {
        const baseUrl = env.IOTEC_PAY_BASE_URL?.replace(/\/$/, "");

        if (
            baseUrl !== "https://pay-staging.iotec.io/api" ||
            env.IOTEC_PAY_CURRENCY !== "ITX"
        ) {
            throw new ConvexError("Purchases are restricted to Iotec staging and ITX.");
        }

        const buyerEmail = args.buyerEmail.trim().toLowerCase();
        if (
            buyerEmail.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)
        ) {
            throw new ConvexError("Enter a valid email address.");
        }

        const blog = await ctx.db.get(args.blogId);
        if (!blog || blog.status !== "published" || blog.isFree) {
            throw new ConvexError("This paid blog is unavailable.");
        }
        if (
            !Number.isFinite(blog.priceAmount) ||
            blog.priceAmount < 500 ||
            blog.priceAmount > 1_000_000_000
        ) {
            throw new ConvexError("This blog does not have a valid ITX test price.");
        }

        const externalId = `blog-${crypto.randomUUID()}`;
        const purchaseId = await ctx.db.insert("blogPurchases", {
            blogId: blog._id,
            buyerEmail,
            externalId,
            amount: blog.priceAmount,
            currency: "ITX",
            status: "pending",
        });

        return {
            purchaseId,
            externalId,
            amount: blog.priceAmount,
            currency: "ITX" as const,
        };
    },
    // The important safety idea is that the browser sends only the blog ID and email.
    // Convex looks up the blog and chooses the amount itself,
    // so a reader can’t change the price in the browser. userId is omitted,
    // so the reader doesn’t need your admin sign-in.
});