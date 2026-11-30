import {Resend} from "@convex-dev/resend";
import {components} from "./_generated/api";
import { internalAction, internalMutation } from "./_generated/server";
import {v} from "convex/values";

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