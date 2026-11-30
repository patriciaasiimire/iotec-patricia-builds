// test the token only

import { internalAction } from "./_generated/server";
import {ConvexError, v} from "convex/values";
import { getIotecPayToken } from "./iotecPay/iotecPayToken";
import { startIotecCollection } from "./iotecPay/iotecPayApi";
import { getIotecCollectionStatus } from "./iotecPay/iotecPayApi";
import { internal } from "./_generated/api";

export const testIotecAuthentication = internalAction({
    // internalAction means this is for backend testing,
    // not something your webpage can call.
    // It asks for a token but returns only null—never the token itself.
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
        if (!/^011177777[0-9]/.test(args.payer)) {
            throw new Error("Use and Iotec ITX test number.");
        }
        return await startIotecCollection({
            externalId: `itx-test-${Date.now()}`,
            payer: args.payer,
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


// This tells TypeScript the exact shape returned by getPurchaseForCollection and the three possible statuses the handler can return.
type PurchaseStatus = "pending" | "succeeded" | "failed";
type PurchaseForStatusCheck = {
    externalId: string;
    amount: number;
    status: PurchaseStatus;
    providerTransactionId: string | null;
};
// action that checks the Iotec transaction ID already saved on a purchase and records a final result.
export const syncPurchaseStatus = internalAction({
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