// test the token only

import { action, internalAction, env } from "./_generated/server";
// env lets a backend function read values configured in Convex, including the BLOG_APP_URL you set.
import {ConvexError, v} from "convex/values";
import { blogPurchaseInputSchema, iotecTestNumberSchema } from "./inputValidation";
import { getIotecPayToken } from "./iotecPay/iotecPayToken";
import { startIotecCollection } from "./iotecPay/iotecPayApi";
import { getIotecCollectionStatus } from "./iotecPay/iotecPayApi";
import { internal } from "./_generated/api";
// import { attachProviderTransactionId } from "./purchases";
import type { Id } from "./_generated/dataModel";

// token helpers
function createAccessToken(): string {
    // makes a random 32-byte token.
    const bytes = crypto.getRandomValues(new Uint8Array(32));

    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashAccessToken(token: string): Promise<string> {
    // this turns token created above into a one-way SHA-256 hash
    // the hash is what Convex stores.
    // The raw token is the reader’s access key.
    const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(token),
    );

    return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
    ).join("");
}

export const testIotecAuthentication = internalAction({
    // internalAction means this is for backend testing,
    // not something your webpage can call.
    // It asks for a token but returns only null
    // never the token itself.
    args: {},
    returns: v.null(),
    handler: async () => {
        await getIotecPayToken();
        return null;
    },
});

export const testIotecCollection = internalAction({
    // This action uses 500 ITX and is not callable from your website.
    // After saving and syncing to development,
    // run it from the development Convex dashboard with a test number such as 0111777771.
    // A response like Pending means Iotec accepted the test request;
    // it does not mean the article is unlocked or that a live payment happened
    args:{
        payer: v.string()
    },
    returns: v.object({id:v.string(), status:v.string()}),
    handler: async (_ctx, args) => {
        const validatedPayer = iotecTestNumberSchema.safeParse(args.payer);
        if (!validatedPayer.success) {
            throw new ConvexError(
                validatedPayer.error.issues[0]?.message ??
                    "Use an Iotec ITX test number from 0111777770 to 0111777779.",
            );
        }
        return await startIotecCollection({
            externalId: `itx-test-${Date.now()}`,
            payer: validatedPayer.data,
            amount: 500,
        });
    },
});

// a dashboard-only action that calls status helper that we wrote in iotecPayApi.ts.
// This checks an existing test collection; it does not start another one.
export const checkIotecCollectionStatus = internalAction({
    // providerTransactionId should be the id returned by testIotecCollection
    // not the externalId that starts with itx-test-.
    args: {
        providerTransactionId: v.string(),
    },
    returns: v.object({
        status: v.string(),
    }),
    handler: async (_ctx, args) => {
        return await getIotecCollectionStatus(args.providerTransactionId);
    },
});

export const startPurchaseCollectionTest = internalAction({
    // The action reads the amount and externalId from your Convex row;
    // it does not let the caller set the price.
    // It saves Iotec’s returned id onto that row,
    // but does not mark the purchase succeeded.
    args:{
        purchaseId: v.id("blogPurchases"),
        payer: v.string(),
    },
    returns: v.object({
        providerTransactionId: v.string(),
        status: v.string(),
    }),
    handler: async (ctx, args) => {
        const purchase = await ctx.runQuery(
            internal.purchases.getPurchaseForCollection,
            { purchaseId: args.purchaseId},
        );

        if (!purchase) {
            throw new ConvexError("Purchase not found.");
        }
        if (
            purchase.status !== "pending" ||
            purchase.providerTransactionId !== null
        ) {
            throw new ConvexError("This purchase is not ready for a new collection.");
        }

        const collection = await startIotecCollection({
            externalId: purchase.externalId,
            payer: args.payer,
            amount: purchase.amount,
        });

        await ctx.runMutation(
            internal.purchases.attachProviderTransactionId,
            {
                purchaseId: args.purchaseId,
                providerTransactionId: collection.id,
            },
        );

        return {
            providerTransactionId: collection.id,
            status: collection.status,
        };
    },
});


// This tells TypeScript the exact shape returned by getPurchaseForCollection
// and the three possible statuses the handler can return.
type PurchaseStatus = "pending" | "succeeded" | "failed";
type PurchaseForStatusCheck = {
    externalId: string;
    amount: number;
    status: PurchaseStatus;
    providerTransactionId: string | null;
};
// action that checks the Iotec transaction ID already saved on a purchase and records a final result.
export const syncPurchaseStatus = action({
    args: {
        purchaseId: v.id("blogPurchases"),
    },
    returns: v.union(
        v.literal("pending"),
        v.literal("succeeded"),
        v.literal("failed"),
    ),
    handler: async (ctx, args): Promise<PurchaseStatus> => {
        const purchase: PurchaseForStatusCheck | null = await ctx.runQuery(
            internal.purchases.getPurchaseForCollection,
            {purchaseId: args.purchaseId},
        );

        if (!purchase) {
            throw new ConvexError("Purchase not found.");
        }
        if (!purchase.providerTransactionId) {
            throw new ConvexError("This purchase has no Iotec transaction ID.");
        }
        if (purchase.status !== "pending") {
            return purchase.status;
        }

        const result = await getIotecCollectionStatus(
            purchase.providerTransactionId,
        );

        if (result.status === "Pending") {
            return "pending";
        }

        if (result.status !== "Success" && result.status !== "Failed") {
            throw new ConvexError("Iotec returned an unrecognized payment status.");
        }

        const status = result.status === "Success" ? "succeeded" : "failed";

        await ctx.runMutation(
            internal.purchases.recordIotecFinalStatus,
            {
                purchaseId: args.purchaseId,
                providerTransactionId: purchase.providerTransactionId,
                status,
            },
        );

        return status;
    },
    // The action uses the saved provider ID,
    // then translates Iotec’s Success/Failed into your app’s lowercase status and saves it.
    // It still does not unlock the article or send an email
});

// Typescript first showed an error that it implicitly assigned type 'any'
// Why it happens
// Convex builds the api and internal types from every function in my project,
// If the handler's return type depends on ctx.runMutation(api....),
// and that function's type depends on api,
// TypeScript goes in a circle and gives up with implicitly has type 'any'

// the function we are calling, createPendingBlogPurchase, returns the following
// returns: v.object({
        // purchaseId: v.id("blogPurchases"),           turns to    purchaseId: Id<:"blogPurchases">
        // externalId: v.string(),                      turns to    externalId: string
        // amount: v.number(),                          turns to    amount: number
        // currency: v.literal("ITX"),                  turns to    currency: "ITX" a literal remains as is
// its these that we need to turn into a type one by one in order to remove this error

// the next fix: what startBlogPurchase itself returns
// purchaseId: v.id("blogPurchases"),       turns to purchaseId: Id<"blogPurchase">
// providerTransactionId: v.string(),       turns to providerTransactionId: string
// status: v.string(),                      turns to status: string

type PendingBlogPurchase = {
    purchaseId: Id<"blogPurchases">,
    externalId: string,
    amount: number,
    currency: "ITX",
};

type StartBlogPurchaseResult = {
    purchaseId: Id<"blogPurchases">,
    providerTransactionId: string,
    status: string,
    accessToken: string;
}
// startBlogPurchase action in iotecPayActions.ts has four stages:

// - createPendingBlogPurchase creates an order in Convex. It gets the price from the blog record, not from the browser.
// - startIotecCollection sends Iotec the payer’s phone number, saved amount, and app-generated reference.
// - attachProviderTransactionId saves the ID Iotec returns onto that order.
// - The action returns the purchase ID, Iotec ID, and initial status—usually Pending.
export const startBlogPurchase = action({
    args: {
        blogId: v.id("blogs"),
        buyerEmail: v.string(),
        payer: v.string(),
    },
    returns: v.object({
        purchaseId: v.id("blogPurchases"),
        providerTransactionId: v.string(),
        status: v.string(),
        accessToken: v.string(),
    }),
    handler: async (ctx, args): Promise<StartBlogPurchaseResult> => {
      const input = blogPurchaseInputSchema.safeParse({
        buyerEmail: args.buyerEmail,
        payer: args.payer,
      });
      if (!input.success) {
        throw new ConvexError(
          input.error.issues[0]?.message ??
            "Check your email address and ITX test number.",
        );
      }

      const purchase: PendingBlogPurchase = await ctx.runMutation(
        internal.purchases.createPendingBlogPurchase,
        {
            blogId: args.blogId,
            buyerEmail: input.data.buyerEmail,
        },
      );

      const accessToken = createAccessToken();
      const accessTokenHash = await hashAccessToken(accessToken);
      const expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000; // 30days

      await ctx.runMutation(
        internal.purchases.savePurchaseAccessTokenHash,
        {
            purchaseId: purchase.purchaseId,
            accessTokenHash,
            expiresAt,
        }
      );

      const collection = await startIotecCollection({
        externalId: purchase.externalId,
        payer: input.data.payer,
        amount: purchase.amount,
      });

      await ctx.runMutation(
        internal.purchases.attachProviderTransactionId,
        {
            purchaseId: purchase.purchaseId,
            providerTransactionId: collection.id,
        },
      );

      return {
        purchaseId: purchase.purchaseId,
        providerTransactionId: collection.id,
        status: collection.status,
        accessToken,
      };
    },
});

type SuccessfulPurchaseForRestore ={
    // This tells TypeScript the exact fields returned by the private lookup. The Id<"blogPurchases"> is more specific than an ordinary string: it represents an ID for a purchase row.
    purchaseId: Id<"blogPurchases">;
    buyerEmail: string;
};
export const requestBlogRestore = action ({
    // args and returns: Convex validates what the browser sends
    // and what the action returns. The browser sends the blog ID and email;
    // the action always returns null.
    args: {
        blogId: v.id("blogs"),
        buyerEmail: v.string(),
    },
    returns: v.null(),

    handler: async (ctx, args): Promise<null> => {
        // Normalize and validate email: trim() removes accidental spaces, toLowerCase() makes email matching consistent, and the regular expression checks its basic shape.
        const buyerEmail = args.buyerEmail.trim().toLowerCase();

        if (
            buyerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)
        ) {
            throw new ConvexError("Enter a valid email address.");
        }

        const purchase: SuccessfulPurchaseForRestore | null =
            await ctx.runQuery(
                // Look up the purchase: ctx.runQuery(...) calls the private query. The explicit SuccessfulPurchaseForRestore | null type means “we found the matching purchase, or we didn’t.”
                internal.purchases.findSuccessfulPurchaseForRestore,
                {
                    blogId: args.blogId,
                    buyerEmail,
                },
            );

            if (!purchase) {
                // Return null if there’s no match: The browser won’t be told whether an email has purchased the article. That avoids exposing purchase records to other people.
                return null;
            }

            const appUrl = env.BLOG_APP_URL?.replace(/\/$/, "");
            if (!appUrl) {
                throw new ConvexError("BLOG_APP_URL is not configured in Convex.");
            }

            // Create the temporary key: restoreToken is the secret key; restoreTokenHash is its one-way fingerprint for the database. The link expires after 15 minutes.
            const restoreToken = createAccessToken();
            const restoreTokenHash = await hashAccessToken(restoreToken);
            const restoreTokenExpiresAt = Date.now() + 15 * 60 * 1000;

            const linkParams = new URLSearchParams({
                id: args.blogId,
                restorePurchaseId: purchase.purchaseId,
                restoreToken,
            });

            // Build the link: /blog is your blog-details route. The query parameters carry the blog ID, purchase ID, and temporary token back to the page.
            const restoreUrl = `${appUrl}/blog?${linkParams.toString()}`;


            // Queue the email privately: This calls the internal email mutation, which saves the hash and sends the link to the email recorded on the purchase—not an arbitrary address from the request.
            const queued: null = await ctx.runMutation(
                internal.sendEmails.queueBlogRestoreEmail,
                {
                    purchaseId: purchase.purchaseId,
                    restoreTokenHash,
                    restoreTokenExpiresAt,
                    restoreUrl,
                },
            );

            return queued;
    },
});

// This is the public action that redeems the emailed link.
// It checks the restore token with the internal mutation you just added, then gives the browser a new access token.
// The restore token itself is never returned.
type RedeemBlogRestoreResult = {
    blogId: Id<"blogs">;
    purchaseId: Id<"blogPurchases">;
    accessToken: string;
} | null;
export const redeemBlogRestore = action({
    args: {
        purchaseId: v.id("blogPurchases"),
        restoreToken: v.string(),
    },
    returns: v.union(
        v.null(),
        v.object({
            blogId: v.id("blogs"),
            purchaseId: v.id("blogPurchases"),
            accessToken: v.string(),
        }),
    ),
    handler: async (ctx, args): Promise<RedeemBlogRestoreResult> => {
        if (!/^[0-9a-f]{64}$/.test(args.restoreToken)) {
            return null;
        }

        const now: number = Date.now();
        const restoreTokenHash: string = await hashAccessToken(args.restoreToken);
        const accessToken: string = createAccessToken();
        const newAccessTokenHash: string = await hashAccessToken(accessToken);
        const accessTokenExpiresAt: number = now + 30 * 24 * 60 * 60 * 1000;
        const blogId: Id<"blogs"> | null = await ctx.runMutation(
            internal.purchases.redeemBlogRestoreToken,
            {
                purchaseId: args.purchaseId,
                restoreTokenHash,
                newAccessTokenHash,
                now,
                accessTokenExpiresAt,
            },
        );

        if (blogId === null) {
            return null;
        }

        return {
            blogId,
            purchaseId: args.purchaseId,
            accessToken,
        };
    },
});
// What each block in the above function is doing
// RedeemBlogRestoreResult describes the two possible outcomes: either null (invalid, expired, or already-used link), or the blog and purchase IDs plus the new access token. The | means “either this shape or that shape.”
// args says the link must provide a purchase ID and restore token. Convex checks that the ID belongs to the blogPurchases table.
// returns describes the same success-or-failure shape at runtime. Keeping it aligned with the TypeScript type helps catch mistakes.
// The first if rejects tokens that don’t have the expected 64-character hexadecimal shape. This is a quick check before doing cryptographic work.
// The token variables do different jobs:
// restoreTokenHash is compared with the hash saved for the emailed link.
// accessToken is a new secret for this browser.
// newAccessTokenHash is what the database stores for that browser token.
// ctx.runMutation(...) asks the private function to atomically verify and consume the one-time link. The explicit Id<"blogs"> | null type means the result will be a blog ID if valid, otherwise null.
// The final return sends the new access token to the browser only on success. The page can store it and use the existing content-access action.

type PurchasedBlogContent = {
    content: string[];
    richContentHtml: string | null;
} | null;

export const getPurchasedBlogContent = action({
    // The browser sends the raw token,
    // but this action hashes it before asking the private query to check it.
    // The raw token and hash are never returned by this action.
    args: {
        blogId: v.id("blogs"),
        purchaseId: v.id("blogPurchases"),
        accessToken: v.string(),
    },
    returns: v.union(
        v.null(),
        v.object({
            content: v.array(v.string()),
            richContentHtml: v.union(v.string(), v.null()),
        }),
    ),
    handler: async (ctx, args): Promise<PurchasedBlogContent> => {
        if (!/^[0-9a-f]{64}$/.test(args.accessToken)) {
            return null;
        }

        const accessTokenHash = await hashAccessToken(args.accessToken);

        const content: PurchasedBlogContent = await ctx.runQuery(
            internal.purchases.getPurchasedBlogContent,
            {
                blogId: args.blogId,
                purchaseId: args.purchaseId,
                accessTokenHash,
                now: Date.now(),
            }
        );

        return content;
    }

});