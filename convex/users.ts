import { internalMutation, mutation, query } from "./_generated/server";
import {components} from "./_generated/api";
import { ConvexError, v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { startsWith } from "zod";

export const createUser = internalMutation({
    args: {
        method: v.union(
            // v.union means “accept either of these shapes.”
            v.object({
            name: v.literal("usernamePasskey"),
            profile: v.object({}),
        }),
        v.object({
            name: v.literal("usernamePassword"),
            profile: v.object({}),
        }),
    ),
    },
    returns: v.id("users"),
    handler: async (ctx) => {
        return await ctx.db.insert("users", { isAdmin: false });
    },
});

// internalMutation registers a backend-only write function. The browser can’t call it directly.
// args checks the information Convex Auth passes when someone signs up. method.name identifies which sign-in method is being used
// returns: v.id("users") promises that the function will return the new user’s ID.
// ctx.db.insert("users", {}) creates a user row. The empty {} is okay because we haven’t added app-specific user fields yet.
// This function doesn’t make the user an admin. It only creates their user record

export const currentUser = query({
    // Convex checks the signed-in session to get your user ID,
    // finds that user’s app record,
    // and returns only whether they’re an admin.
    // It doesn’t accept a user ID from the browser,
    // because that could let someone pretend to be a different user.
    args: {},
    returns: v.union(
        v.null(),
        v.object({
            isAdmin: v.boolean(),
            profileImageUrl: v.union(v.string(), v.null()),
        }),
    ),
    handler: async (ctx) => {
        const userId = await getAuthUserId(ctx);

        if (userId === null) {
            return null;
        }

        const user = await ctx.db.get(userId);

        if (!user) {
            return null;
        }

        return {
            isAdmin: user.isAdmin === true,
            profileImageUrl: user.profileImageId
                ? await ctx.storage.getUrl(user.profileImageId)
                : null,
        };
    },
});

export const generateProfileImageUploadUrl = mutation({
    args: {},
    returns: v.string(),
    handler: async (ctx) => {
        const userId = await getAuthUserId(ctx);
        if (userId === null) {
            throw new ConvexError("Sign in to change your profile photo.");            
        }

        const user = await ctx.db.get(userId);
        if (user?.isAdmin !== true) {
            throw new Error("Only an admin can change this profile photo.");            
        }

        return await ctx.storage.generateUploadUrl();
    },
});

export const saveProfileImage = mutation({
    args: {
        profileImageId: v.id("_storage"),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const userId = await getAuthUserId(ctx);
        if (userId === null) {
            throw new ConvexError("Sign in to change your profile photo.");            
        }

        const user = await ctx.db.get(userId);
        if (user?.isAdmin !== true) {
            throw new ConvexError("Only an admin can change this profile photo");            
        }

        const image = await ctx.db.system.get("_storage", args.profileImageId);
        if (!image || !image.contentType?.startsWith("image/") || image.size > 5 * 1024 * 1024) {
            throw new ConvexError("Choose an smaller than 5 MB");            
        }

        await ctx.db.patch(userId, {
            profileImageId: args.profileImageId,
        });

        return null;
    },
});

export const transferAdmin = mutation({
    args: {
        newAdminUsername: v.string(),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const currentAdminId = await getAuthUserId(ctx);

        if (currentAdminId === null) {
            throw new Error("You must be signed in to transfer admin access");
        }

        const currentAdmin = await ctx.db.get(currentAdminId);

        if (currentAdmin?.isAdmin !== true) {
            throw new Error("Only an existing admin can transfer admin access.");
            
        }

        const newAdminId = await ctx.runQuery(
            components.authUsername.public.getUserIdByUsername,
            { username: args.newAdminUsername },
        );

        if (newAdminId == null) {
            throw new Error("No account was found with that username.");
            
        }

        if (newAdminId === currentAdminId) {
            throw new Error("Choose a different account from your current one.");
            
        }

        const newAdmin = ctx.db.normalizeId("users", newAdminId); // Checks that the string really is a users ID and returns Id<"users"> | null

        if (!newAdmin) {
            throw new Error("The selected account doesn't exist in the app.");
            
        }

        await ctx.db.patch(currentAdminId, {isAdmin: false});
        await ctx.db.patch(newAdmin, {isAdmin: true});
    }
});