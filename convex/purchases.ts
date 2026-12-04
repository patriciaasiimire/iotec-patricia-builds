// This public mutation will accept only a blog ID. This is a guest checkout, the reader doesnt have to sign in
// the browser won’t get to choose who is buying or how much the blog costs.

import { ConvexError, v } from "convex/values";
import { env, internalMutation, internalQuery } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { buyerEmailSchema } from "./inputValidation";

export const createPendingBlogPurchase = internalMutation({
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

        const buyerEmail = buyerEmailSchema.safeParse(args.buyerEmail);
        if (!buyerEmail.success) {
            throw new ConvexError(
                buyerEmail.error.issues[0]?.message ?? "Enter a valid email address.",
            );
        }

        const blog = await ctx.db.get(args.blogId);
        if (!blog || blog.status !== "published" || blog.isFree) {
            throw new ConvexError("This paid blog is unavailable.");
        }
        if (
            blog.currency !== "ITX" ||
            !Number.isSafeInteger(blog.priceAmount) ||
            blog.priceAmount < 500 ||
            blog.priceAmount > 1_000_000_000
        ) {
            throw new ConvexError("This blog does not have a valid ITX test price.");
        }

        const externalId = `blog-${crypto.randomUUID()}`;
        const purchaseId = await ctx.db.insert("blogPurchases", {
            blogId: blog._id,
            buyerEmail: buyerEmail.data.toLowerCase(),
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

export const getPurchaseForCollection = internalQuery({
    args: {
        purchaseId: v.id("blogPurchases"),
    },
    returns: v.union(
        v.null(),
        v.object({
            externalId: v.string(),
            amount: v.number(),
            status: v.union(
                v.literal("pending"),
                v.literal("succeeded"),
                v.literal("failed"),
            ),
            providerTransactionId: v.union(v.string(), v.null()),
        }),
    ),
    handler: async (ctx, args) => {
        const purchase = await ctx.db.get(args.purchaseId);
        if (!purchase) return null;

        return {
            externalId: purchase.externalId,
            amount: purchase.amount,
            status: purchase.status,
            providerTransactionId: purchase.providerTransactionId ?? null,

// The three IDs have different jobs:

// purchaseId identifies the row in your Convex table.
// externalId is the reference your app generated for Iotec.
// providerTransactionId is Iotec’s transaction ID, which is currently empty on this row.
        };
    },
});

// We’ll start with finding an eligible purchase. This step does not send an email yet. It teaches the backend how to find a successful purchase for the blog and email the reader enters.
type SuccessfulPurchaseForRestore = {
    purchaseId: Id<"blogPurchases">;
    buyerEmail: string;
};
// In simple terms: it searches the purchase records for “this email, this blog, and payment succeeded.” The index makes that a focused lookup; .take(1) keeps it bounded. If there are multiple successful purchases, .order("desc") and .take(1) pick the newest match.

// The result’s explicit TypeScript type says it can be either null or an object containing a purchase ID and email. This is an internalQuery, so readers cannot call it directly; the restore action will use it privately and give the reader the same neutral response whether a match exists or not.

// Because Resend is still in test mode, real inboxes won’t receive these messages. For the demo, use delivered@resend.dev as the email on a new staging test purchase, so the restore link can be sent to Resend’s test recipient.

export const findSuccessfulPurchaseForRestore = internalQuery({
    args: {
        blogId: v.id("blogs"),
        buyerEmail: v.string(),
    },
    returns: v.union(
        v.null(),
        v.object({
            purchaseId: v.id("blogPurchases"),
            buyerEmail: v.string(),
        }),
    ),
    handler: async (ctx, args):
    Promise<SuccessfulPurchaseForRestore | null> => {
        const buyerEmail = args.buyerEmail.trim().toLowerCase();

        const matches = await ctx.db
            .query("blogPurchases")
            .withIndex("by_buyerEmail_and_blogId_and_status", (q) =>
            q
                .eq("buyerEmail", buyerEmail)
                .eq("blogId", args.blogId)
                .eq("status", "succeeded"),
            )
            .order("desc")
            .take(1);
        
        const purchase = matches[0];

        if (!purchase) {
            return null;
        }

        return {
            purchaseId: purchase._id,
            buyerEmail: purchase.buyerEmail,
        };
        
    },
});

// What this function below does
// args describes what this backend function accepts. It needs the purchase ID, the hash of the link token, a hash for a new browser-access token, and timestamps. The tokens themselves are not stored here.
// The first if is the lock on the door. It rejects missing purchases, unpaid purchases, mismatched tokens, and expired links.
// The second if checks the shapes of the hashes and expiry. Each SHA-256 hash should be 64 hexadecimal characters.
// ctx.db.patch(...) updates the purchase. It records that the email was verified and replaces the access-token hash with a fresh one. Setting the optional restore-token fields to undefined removes them, so the emailed link cannot be used again.
// The return type is Id<"blogs"> | null. In plain language: “return the blog ID if the link was valid; otherwise return nothing.”
// This function is internal, so a browser cannot call it directly.
export const redeemBlogRestoreToken = internalMutation({
    args: {
        purchaseId: v.id("blogPurchases"),
        restoreTokenHash: v.string(),
        newAccessTokenHash: v.string(),
        now: v.number(),
        accessTokenExpiresAt: v.number(),
    },
    returns: v.union(v.null(), v.id("blogs")),
    handler: async (ctx, args): Promise<Id<"blogs"> | null> => {
        const purchase = await ctx.db.get(args.purchaseId);

        if (!purchase || purchase.status !== "succeeded" || purchase.restoreTokenHash !== args.restoreTokenHash || purchase.restoreTokenExpiresAt === undefined || purchase.restoreTokenExpiresAt <= args.now) {
            return null;
        }

        if (!/^[0-9a-f]{64}$/.test(args.restoreTokenHash) || !/^[0-9a-f]{64}$/.test(args.newAccessTokenHash)) {
            return null;
        }

        await ctx.db.patch(args.purchaseId, {
            emailVerifiedAt: args.now,
            accessTokenHash: args.newAccessTokenHash,
            accessTokenExpiresAt: args.accessTokenExpiresAt,
            restoreTokenHash: undefined,
            restoreTokenExpiresAt: undefined,
        });

        return purchase.blogId;
    },
});

export const getPurchasedBlogContent = internalQuery({
    // This returns the text only if the purchase is for this blog, succeeded, and has the matching unexpired token hash. now comes from the action in the next step so the query stays deterministic.
    args: {
        blogId: v.id("blogs"),
        purchaseId: v.id("blogPurchases"),
        accessTokenHash: v.string(),
        now: v.number(),
    },
    returns: v.union(
        v.null(),
        v.object({
            content: v.array(v.string()),
            richContentHtml: v.union(v.string(), v.null()),
        }),
    ),
    handler: async (ctx, args) => {
        const purchase = await ctx.db.get(args.purchaseId);

        if (
            !purchase ||
            purchase.blogId !== args.blogId ||
            purchase.status !== "succeeded" ||
            purchase.accessTokenHash !== args.accessTokenHash ||
            purchase.accessTokenExpiresAt === undefined ||
            purchase.accessTokenExpiresAt <= args.now
        ) {
            return null;
        }

        const blog = await ctx.db.get(args.blogId);

        if (!blog || (blog.status !== "published" && blog.status !== "archived") || blog.isFree) {
            // This does not make archived articles public: the function only returns content after the earlier successful-purchase and valid-token checks.
            return null;
        }

        return {
            content: blog.content,
            richContentHtml: blog.richContentHtml ?? null,
        };
    },
});

export const attachProviderTransactionId = internalMutation({
    // internalMutation means the website can’t call this directly.
    // Later, our backend payment action will call it with Iotec’s returned id.
    // The ID is saved, but the purchase remains pending until we verify the provider’s final status.
    args: {
        purchaseId: v.id("blogPurchases"),
        providerTransactionId: v.string(),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const purchase = await ctx.db.get(args.purchaseId);

        if (!purchase) {
            throw new ConvexError("Purchase not found.");
        }
        if (purchase.status !== "pending") {
            throw new ConvexError("Only pending purchases can be updated.")
        }
        if (purchase.providerTransactionId) {
            throw new ConvexError("This purchase already has an Iotec transaction ID.");
        }

        await ctx.db.patch(args.purchaseId, {
            providerTransactionId: args.providerTransactionId,
        });

        return null;
    },
});

export const savePurchaseAccessTokenHash = internalMutation({
    // This is an internal mutation, so the browser cannot call it directly. Later, the purchase action will generate a secret token, calculate its hash, and call this function. Convex stores the hash and expiry—not the usable token itself.
    args: {
        purchaseId: v.id("blogPurchases"),
        accessTokenHash: v.string(),
        expiresAt: v.number(),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const purchase = await ctx.db.get(args.purchaseId);

        if (!purchase) {
            throw new ConvexError("Purchase not found");
        }
        if (purchase.status !== "pending" || purchase.accessTokenHash) {
            throw new ConvexError("An access token cannot be added to this purchase.");
        }
        if (!/^[0-9a-f]{64}$/.test(args.accessTokenHash)) {
            throw new ConvexError("Invalid access-token hash.");
        }

        await ctx.db.patch(args.purchaseId, {
            accessTokenHash: args.accessTokenHash,
            accessTokenExpiresAt: args.expiresAt,
        });

        return null;
    },
});

export const recordIotecFinalStatus = internalMutation({
    // The checks make sure we update the right purchase,
    // don’t overwrite a different final result,
    // and can safely process the same result more than once.
    args:{
        purchaseId: v.id("blogPurchases"),
        providerTransactionId: v.string(),
        status: v.union(v.literal("succeeded"), v.literal("failed")),
    },
    returns: v.null(),
    handler: async (ctx, args) => {
        const purchase = await ctx.db.get(args.purchaseId);

        if (!purchase) {
            throw new ConvexError("Purchase not found.");
        }
        if (purchase.providerTransactionId !== args.providerTransactionId) {
            throw new ConvexError("This Iotec transaction is not linked to the purchase.");
        }

        if (purchase.status === args.status) {
            return null;
        }
        if (purchase.status !== "pending") {
            throw new ConvexError("This purchase already has a different final status.");
        }

        await ctx.db.patch(args.purchaseId, {status: args.status});
        return null;
    },
});