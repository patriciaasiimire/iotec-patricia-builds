import { components, internal } from "./_generated/api";
import { env } from "./_generated/server";
import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupUsernamePasskey } from "@convex-dev/auth/methods/username-passkey/server";
import { setupUsernamePassword } from "@convex-dev/auth/methods/username-password/server";

const auth = setupConvexAuth({ component: components.auth });

export const { signOut, refreshSession, isAuthenticated} = auth;

// passkey setup
export const {
    startSignInWithUsernamePasskey,
    startAutofillSignInWithUsernamePasskey,
    finishSignUpWithUsernamePasskey,
    finishSignInWithUsernamePasskey,
} = setupUsernamePasskey(auth, {
    component: components.authPasskey,
    usernameComponent: components.authUsername,
    rpId: env.PASSKEY_RP_ID ?? "localhost",
    origin: env.PASSKEY_ORIGIN?.split(",") ?? "http://localhost:5173",
}).attachUserCallbacks({
    createUser: internal.users.createUser,
});

// username-password setup
export const {
//     What this does:

// setupUsernamePassword(...) connects the password method to the two components you mounted.
// signUpWithUsernamePassword and signInWithUsernamePassword give the front end functions to create an account and log in.
// createUser reuses the function you just updated, so password sign-ups also get a user record with isAdmin: false.
// changePassword lets a signed-in password user change their password. It requires the current password; this method doesn’t provide a “forgot password” email flow, so plan to keep the new password in a password manager.
// This adds password auth; it does not remove or replace the passkey exports.
    signUpWithUsernamePassword,
    signInWithUsernamePassword,
    changePassword,
} = setupUsernamePassword(auth, {
    component: components.authPassword,
    usernameComponent: components.authUsername,
}).attachUserCallbacks({
    createUser: internal.users.createUser,
});