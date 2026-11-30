// helper that starts an Iotec collection.

import { env } from "../_generated/server";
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
        throw new Error("This test helper only allows Iotec staging with ITX.");
    }
    
    if (!Number.isFinite(args.amount) || args.amount < 500 || args.amount > 1_000_000_000) {
        throw new Error("The collection amount is outside Iotec's allowed range.");
    }

    if (!walletId) {
        throw new Error("Iotec staging wallet is not configured.");
    }

    if (!/^011177777[0-9]$/.test(args.payer)) {
        throw new Error("Use an Iotec ITX test number.");
        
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
            payer: args.payer,
            amount: args.amount,
            transactionChargesCategory: "ChargeWallet",
        }),
    });


    if (!response.ok) {
        throw new Error(`Iotec collection request failed with HTTP ${response.status}.`);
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
        throw new Error("Iotec returned an unexpected collection response.");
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