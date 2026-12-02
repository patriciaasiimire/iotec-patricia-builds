import {Resend} from "@convex-dev/resend";
import {components} from "./_generated/api";
import { ConvexError, v } from "convex/values";
import { internalMutation } from "./_generated/server";

const resend = new Resend(components.resend, {});

export const sendTestEmail = internalMutation({
// internalMutation keeps the test function for backend use; readers can’t call it from your page.
// components.resend connects your code to the Resend component you mounted.
// delivered@resend.dev is Resend’s test recipient, so this is not yet a real purchase email.
// returns: v.null() means the function sends no secret or email content back to a caller.
    args: {},
    returns: v.null(),
    handler: async (ctx) => {
        await resend.sendEmail(ctx, {
            from: "Blog Test <onboarding@resend.dev>",
            to: "delivered@resend.dev",
            subject: "My blog email test",
            html: "<p>Resend is connected to Convex.</p>",
        });
        return null;
    },
});

export const queueBlogRestoreEmail = internalMutation({
//     What this does:

// Checks the purchase: only a successful purchase can get a restore email.
// Checks the token information: the database will store its hash and expiry, never the usable token.
// Saves the hash: Convex can later check whether the link’s token matches.
// Queues the email: it sends the link only to the email address saved on that purchase—not to an address chosen at restore time.
    args: {
        purchaseId: v.id("blogPurchases"),
        restoreTokenHash: v.string(),
        restoreTokenExpiresAt: v.number(),
        restoreUrl: v.string(),
    },
    returns: v.null(),
    handler: async (ctx, args): Promise<null> => {
        const purchase = await ctx.db.get(args.purchaseId);

        if (!purchase || purchase.status !== "succeeded") {
            throw new ConvexError("A successful purchase is required to restore access.");
        }

        if (!/^[0-9a-f]{64}$/.test(args.restoreTokenHash)) {
            throw new ConvexError("Invalid restore-token hash.");   
        }

        if (args.restoreTokenExpiresAt <= Date.now()) {
            throw new ConvexError("The restore link has already expired.");
        }

        const emailSafeUrl = args.restoreUrl
            .replace(/&/g, "&amp;")
            .replace(/"/g, "&quot;");

        await ctx.db.patch(args.purchaseId, {
            restoreTokenHash: args.restoreTokenHash,
            restoreTokenExpiresAt: args.restoreTokenExpiresAt,
        });

        await resend.sendEmail(ctx, {
            from: "Blog Test <onboarding@resend.dev>",
            to: purchase.buyerEmail,
            subject: "Restore access to your blog",
            html: `
                    <p>Use this one-time link to restore access:</p>
                    <p><a href="${emailSafeUrl}"> Restore access</a></p>
                    <p>This link expires in 15 mins.</p>
                    `,
            text: `Restore access using this one-time link. It expires in 15 mins: ${args.restoreUrl}`,
        });

        return null;
    },
});