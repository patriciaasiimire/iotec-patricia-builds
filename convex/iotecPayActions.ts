// test the token only

import { internalAction } from "./_generated/server";
import {v} from "convex/values";
import { getIotecPayToken } from "./iotecPay/iotecPayToken";
import { startIotecCollection } from "./iotecPay/iotecPayApi";
import { getIotecCollectionStatus } from "./iotecPay/iotecPayApi";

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