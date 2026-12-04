import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const getHomepageHeroImage = query({
    args: {},
    returns: v.union(v.string(), v.null()),
    handler: async (ctx) => {
        const settings = await ctx.db
            .query("siteSettings")
            .withIndex("by_key", (q) => q.eq("key", "homepageHero"))
            .unique();

        return settings ? await ctx.storage.getUrl(settings.imageId) : null;
    },
});

export const generateHeroImageUploadUrl = mutation({
    args: {},
    returns: v.string(),
    handler: async (ctx) => {
        const userId = await getAuthUserId(ctx);
        if (userId === null) {
            throw new ConvexError("Sign in to change the homepage photo.");
        }

        const user = await ctx.db.get(userId);
        if (user?.isAdmin !== true) {
            throw new ConvexError("Only an admin can change the homepage photo.");
        }

        return await ctx.storage.generateUploadUrl();
    },
});

export const saveHomepageHeroImage = mutation({
    args: {
        imageId: v.id("_storage"),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (userId === null) {
            throw new ConvexError("Sign in to change the homepage photo.");
        }

        const user = await ctx.db.get(userId);
        if (user?.isAdmin !== true) {
            throw new ConvexError("Only an admin can change the homepage photo.");
        }

        const image = await ctx.db.system.get("_storage", args.imageId);
        if (
            !image ||
            !image.contentType?.startsWith("image/") ||
            image.size > 5 * 1024 * 1024
        ) {
            throw new ConvexError("Choose an image smaller than 5 MB.");
        }

        const settings = await ctx.db
            .query("siteSettings")
            .withIndex("by_key", (q) => q.eq("key", "homepageHero"))
            .unique();

        if (settings) {
            await ctx.db.patch(settings._id, { imageId: args.imageId });
        } else {
            await ctx.db.insert("siteSettings", {
                key: "homepageHero",
                imageId: args.imageId,
            });
        }

        return null;
    },
});
