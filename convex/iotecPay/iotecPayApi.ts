// helper that starts an Iotec collection.

import { env } from "../_generated/server";
import { ConvexError } from "convex/values";
import { iotecTestNumberSchema } from "../inputValidation";
import { getIotecPayToken } from "./iotecPayToken";

// start collection
export async function startIotecCollection(
    args:{
        externalId: string,
        payer: string,
        amount: number,
    }
): Promise<{ id: string; status: string}> {
    const baseUrl = env.IOTEC_PAY_BASE_URL?.replace(/\/$/, "");
    const walletId = env.IOTEC_PAY_WALLET_ID;
    const currency = env.IOTEC_PAY_CURRENCY;
    
    
    if (
        baseUrl !== "https://pay-staging.iotec.io/api" ||
        currency !== "ITX"
    ) {
        throw new ConvexError("Iotec test checkout is currently unavailable.");
    }
    
    if (!Number.isSafeInteger(args.amount) || args.amount < 500 || args.amount > 1_000_000_000) {
        throw new ConvexError("The test payment amount must be a whole number from 500 to 1,000,000,000 ITX.");
    }

    if (!walletId) {
        throw new ConvexError("Iotec test checkout is temporarily unavailable.");
    }

    const payer = iotecTestNumberSchema.safeParse(args.payer);
    if (!payer.success) {
        throw new ConvexError(
            payer.error.issues[0]?.message ??
                "Use an Iotec ITX test number from 0111777770 to 0111777779.",
        );
    }

    const token = await getIotecPayToken();
    const response = await fetch(`${baseUrl}/collections/collect`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            category: "MobileMoney",
            currency,
            walletId,
            externalId: args.externalId,
            payer: payer.data,
            amount: args.amount,
            transactionChargesCategory: "ChargeWallet",
        }),
    });


    if (!response.ok) {
        throw new ConvexError("Iotec could not start the test payment. Please try again.");
    }

    const result: unknown = await response.json();

    if (
        typeof result !== "object" ||
        result === null ||
        !("id" in result) ||
        typeof result.id !== "string" ||
        !("status" in result) ||
        typeof result.status !== "string"
    ) {
        throw new ConvexError("Iotec returned an unexpected response. Please try again.");
    }

    return {id: result.id, status:result.status};

}

// status-check helper
// The helper gets a fresh token,
// asks the documented staging status URL about the provider’s transaction ID,
// then returns only the status—not the token or the whole provider response.
export async function getIotecCollectionStatus(
    providerTransactionId: string,
): Promise<{status: string}> {
    const baseUrl = env.IOTEC_PAY_BASE_URL?.replace(/\/$/, "");
    const currency = env.IOTEC_PAY_CURRENCY;

    if (
        baseUrl !== "https://pay-staging.iotec.io/api" ||
        currency !== "ITX"
    ) {
        throw new Error("This test helper only allows Iotec staging with ITX.");
    }

    const token = await getIotecPayToken();
    const response = await fetch(
        `${baseUrl}/collections/status/${encodeURIComponent(providerTransactionId)}`,
        {
            method: "GET",
            headers: {Authorization: `Bearer ${token}`},
        },
    );

    if (!response.ok) {
        throw new Error(`Iotec status check failed with HTTP ${response.status}.` );
    }

    const result: unknown = await response.json();

    if (
        typeof result !== "object" ||
        result === null ||
        !("status" in result) ||
        typeof result.status !== "string"
    ) {
        throw new Error("Iotec returned an unexpected status response.");
    }

    return {status: result.status};
}