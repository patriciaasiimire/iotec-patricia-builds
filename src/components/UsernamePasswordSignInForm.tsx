import { useState } from "react";
import { 
    useSignInWithUsernamePassword,
    useSignUpWithUsernamePassword,
 } from "@convex-dev/auth/methods/username-password/react";
import { DEFAULT_MIN_PASSWORD_LENGTH } from "@convex-dev/auth/methods/username-password";
import { api } from "../../convex/_generated/api";


// The mode state decides whether the form signs someone in or creates an account.
// The two hooks are called at the top of the component
// React hooks must not be hidden inside an if.
// DEFAULT_MIN_PASSWORD_LENGTH comes from your installed Convex Auth package;
// it is 10 characters.

// The switch blocks turn Convex’s specific error codes into messages a person can understand.
// satisfies never asks TypeScript to warn us if Convex adds a new error we haven’t handled
export function UsernamePasswordSignInForm(){
    const {signIn, pending: signInPending} = useSignInWithUsernamePassword(api.auth);
    const {signUp, pending: signUpPending} = useSignUpWithUsernamePassword(api.auth);

    const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const pending = signInPending || signUpPending;

    return (
        <section className="rounded-2xl border border-[#e8e6e0] bg-white p-6 shadow-sm sm:p-8">
            <h2 className="font-serif text-xl font-medium tracking-tight text-foreground">
                {mode === "signIn" ? "Sign in with password" : "Create a password account."}
            </h2>

            <form
            className="mt-6 space-y-4"
            onSubmit={async (event) => {
                event.preventDefault();
                setError(null);

                if (mode === "signIn") {
                    const result = await signIn({username, password});

                    if (result.status === "complete") return;

                    switch (result.userError.error) {
                        case "USER_NOT_FOUND":
                            setError("No existing account with that username.");
                            break;
                        case "INVALID_CREDENTIALS":
                            setError("The username or password is incorrect.");
                            break;
                        case "PASSWORD_TOO_SHORT":
                            setError(`Use at least ${result.userError.minimumLength} characters.`);
                            break;
                        case "PASSWORD_TOO_LONG":
                            setError(`Use no more that ${result.userError.maximumLength} characters.`);
                            break;
                        case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
                            setError("Remove spaces from the beginning or end of the password.");
                            break;
                        case "RATE_LIMITED":
                            setError(`Too many attempts. Try again in ${Math.ceil(result.userError.retryAfterMs / 1000)} seconds.`);
                            break;
                        case "OTHER_ERROR":
                            console.error("Password sign-in failed:", result.userError.cause);
                            setError("Something went wrong. Please try again.");
                            break;
                    
                        default:
                            result.userError satisfies never;
                    }

                    return;
                }

                const result = await signUp({username, password});

                if (result.status === "complete") return;

                switch (result.userError.error) {
                    case "USERNAME_TAKEN":
                        setError("That username is already taken. Choose another one.");
                        break;
                    case "USERNAME_TOO_SHORT":
                        setError(`Use at least ${result.userError.minimumLength} username characters.`);
                        break;
                    case "USERNAME_TOO_LONG":
                        setError(`Use no more than ${result.userError.maximumLength} username characters.`);
                        break;
                    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
                        setError("Remove spaces from the beginning or end of the username.");
                        break;
                    case "USERNAME_HAS_INVALID_CHARACTERS":
                        setError("The username contains characters that aren't allowed.");
                        break;
                    case "PASSWORD_TOO_SHORT":
                        setError(`Use at least ${result.userError.minimumLength} password characters.`);
                        break;
                    case "PASSWORD_TOO_LONG":
                        setError(`Use no more that ${result.userError.maximumLength} password characters.`);
                        break;
                    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
                        setError("Remove spaces from the beginning or end of password.");
                        break;
                    case "PASSWORD_TOO_COMMON":
                        setError("That password is too common. Choose a stronger one.");
                        break;
                    case "OTHER_ERROR":
                        console.error("Password sign-up failed:", result.userError.cause);
                        setError("Something went wrong. Please try again.");
                        break;
                
                    default:
                        result.userError satisfies never;
                }
            }}
            >
                <div className="space-y-2">
                    <label htmlFor="password-login-username" className="text-sm font-medium text-foreground">
                        Username
                    </label>
                    <input
                        id="password-login-username"
                        name="username"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        autoComplete="username"
                        required
                        disabled={pending}
                        className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                    />
                </div>

                <div className="space-y-2">
                    <label htmlFor="password-login-password" className="text-sm font-medium text-foreground">
                        Password
                    </label>
                    <input
                        id="password-login-password"
                        type="password"
                        name="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                        minLength={mode === "signUp" ? DEFAULT_MIN_PASSWORD_LENGTH : undefined}
                        required
                        disabled={pending}
                        className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                    />
                </div>

                 {error !== null && (
                    <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
                        {error}
                    </p>
                 )}

                 <button
                    type="submit"
                    disabled={pending}
                    className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                 >
                    {pending
                        ? "Please wait..."
                        : mode === "signIn"
                            ? "Sign in"
                            : "Create account"
                    }
                 </button>

            </form>

            <button type="button" disabled={pending} onClick={() => {
                setMode(mode === "signIn" ? "signUp" : "signIn");
                setError(null);
            }} className="mt-4 w-full rounded-lg border border-[#e8e6e0] px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60">
                {mode === "signIn" ? "Create a password account" : "Already have an account? Sign in"}

            </button>
        </section>
    );
}