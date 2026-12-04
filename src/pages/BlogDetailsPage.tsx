// BlogDetailsPage.tsx
import { useAction, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { blogPurchaseInputSchema } from "../../convex/inputValidation";
import { useLocation } from "../navigation/RouterContext";
import { useEffect, useState } from "react";

import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from '../navigation/RouterContext';
import { PATHS } from '../navigation/paths';
import { SimpleEditor } from '@/components/tiptap-templates/simple/simple-editor';

function ArticleBody({
  richContentHtml,
  paragraphs,
}: {
  richContentHtml: string | null;
  paragraphs: string[];
}) {
  if (richContentHtml !== null) {
    return <SimpleEditor key={richContentHtml} initialContent={richContentHtml} editable={false} />;
  }

  return (
    <div className="space-y-5">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="leading-relaxed text-foreground">
          {paragraph}
        </p>
      ))}
    </div>
  );
}

export function BlogDetailsPage() {
  const navigate = useNavigate();

  // These remember which demo network the reader selected, the phone number they typed, and the demo message to display.
  // const [selectedProvider, setSelectedProvider] = useState<"MTN" | "Airtel">("MTN");
  const [phoneNumber, setPhoneNumber] = useState("");
  // const [demoMessage, setDemoMessage] = useState("");

  // These are temporary values in the page:
  // the email the reader types, whether the request is in progress,
  // what to tell the reader,
  // and the Convex purchase ID we’ll need for the next status-check step.
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerEmailError, setBuyerEmailError] = useState<string | null>(null);
  const [phoneNumberError, setPhoneNumberError] = useState<string | null>(null);
  const [isStartingPurchase, setIsStartingPurchase] = useState(false);
  const [purchaseMessage, setPurchaseMessage] = useState("");
  const [purchaseId, setPurchaseId] = useState<Id<"blogPurchases"> | null>(null);

  const [accessToken, setAccessToken] = useState<string | null>(null); // The token is null until this browser has one.
  const [paidContent, setPaidContent] = useState<{
    blogId: Id<"blogs">,
    paragraphs: string[],
    richContentHtml: string | null,
  } | null>(null); // paidContent also remembers which blog it belongs to, so switching to another blog won’t display the previous article.

  // accessMode remembers which tab the reader selected.
  const [accessMode, setAccessMode] = useState<"new" | "restore">("new");
  // track when a check is in progress
  const [isCheckingPurchase, setIsCheckingPurchase] = useState(false);

  // This is a boolean: false means idle; true means the request is in progress. We’ll use it to disable the button and show “Sending…” while waiting.
  const [isRequestingRestore, setIsRequestingRestore] = useState(false);

  // Read ID from the url
  const { search } = useLocation();
  const blogId = new URLSearchParams(search).get('id');


    // status-check function
  const checkPurchaseStatus = useAction(api.iotecPayActions.syncPurchaseStatus);

  const getPurchasedBlogContent = useAction(
    api.iotecPayActions.getPurchasedBlogContent,
  );

  // useAction gives React a function to call the public Convex action. The generated api type tells TypeScript which arguments it needs: a blog ID and an email.
  const requestBlogRestore = useAction(
    api.iotecPayActions.requestBlogRestore,
  );
  
  const redeemBlogRestore = useAction(
    // This gives the page a typed function for calling the backend action.
    api.iotecPayActions.redeemBlogRestore,
  );
  // useAction gives the component a function that calls your public Convex action.
  // We use api... because the browser must not call internal functions.


  // this useEffect automatically restores the purchase ID when the page reloads
  useEffect((): (() => void) | void => {
    // useEffect runs after the page loads or the blog URL changes. It’s appropriate here because reading browser storage and calling Convex are side effects—not work to do while React is rendering.
    if (!blogId) return;

    let cancelled = false;

    const restoreSavedAccess = async (): Promise<void> => {
      // This function reads the two saved values. If either is missing, there’s no complete purchase to restore, so it stops.
      setPurchaseId(null);
      setAccessToken(null);
      setPaidContent(null);
      setPurchaseMessage("");

      try {
        // It restores the purchase ID and token into React state. localStorage returns plain strings
        const savedPurchaseId: string | null = localStorage.getItem(`blog-purchase:${blogId}`);
        const savedAccessToken: string | null = localStorage.getItem(`blog-access:${blogId}`);

        if (!savedPurchaseId || !savedAccessToken) {
          if (savedPurchaseId || savedAccessToken) {
            setPurchaseMessage("Saved access information is incomplete in this browser.");
          }
          return;
        }

        // the Id<...> casts tell TypeScript which ID types we intend to pass. Convex still validates IDs and checks the token on the server.
        const restoredPurchaseId: Id<"blogPurchases"> = savedPurchaseId as Id<"blogPurchases">;
        const restoredBlogId: Id<"blogs"> = blogId as Id<"blogs">;

        setPurchaseId(restoredPurchaseId);
        setAccessToken(savedAccessToken);
        setIsCheckingPurchase(true);

        // It checks status first. Pending or failed means stop and keep the paywall. Only succeeded proceeds to request the article.
        const status: "pending" | "succeeded" | "failed" = await checkPurchaseStatus({purchaseId: restoredPurchaseId });

        if (cancelled) return;

        if (status === "pending") {
          setPurchaseMessage("Payment is still pending. Check again in a little while.");
          return;
        }

        if (status === "failed") {
          setPurchaseMessage("The payment did not succeed.");
          return;
        }

        const content = await getPurchasedBlogContent({
          blogId: restoredBlogId,
          purchaseId: restoredPurchaseId,
          accessToken: savedAccessToken,
        });

        if (cancelled) return;

        if (content === null) {
          setPurchaseMessage("Payment is confirmed, but theis token is invalid or expired.");
          return;
        }

        // It puts returned paragraphs in paidContent. Your existing render condition then displays those paragraphs instead of the paywall.
        setPaidContent({
          blogId: restoredBlogId,
          paragraphs: content.content,
          richContentHtml: content.richContentHtml,
        });
        setPurchaseMessage("Payment confirmed. The full article is unlocked.");
      } catch (error) {
        if (!cancelled) {
          setPurchaseMessage(
            error instanceof Error ? error.message : "Could not restore access."
          );
        }
      } finally {
        // The cleanup flag prevents stale updates. If the reader navigates away while Convex is responding, the old effect won’t update the new page’s state.
        if (!cancelled) setIsCheckingPurchase(false);
      }
    };

    void restoreSavedAccess();

    return ()=> {
      cancelled = true;
    };
  }, [blogId, checkPurchaseStatus, getPurchasedBlogContent]);

  // this useEffect processed the email link: It reads the link parameters, redeems the one-time token, saves the new browser token, requests the article, and removes the secret from the address bar.
  useEffect((): (()=>void) | void => {
//     How to explain this simply
// Imagine the email link is a single-use ticket:

// URLSearchParams reads the ticket number and purchase ID from the address bar.
// redeemBlogRestore(...) asks Convex whether the ticket is real, belongs to a successful purchase, and hasn’t expired or been used.
// If valid, Convex returns a new browser access token. The ticket itself is consumed.
// The page saves the new token in localStorage and asks Convex for the article.
// setPaidContent(...) gives React the paragraphs to display.
// navigate(..., { replace: true }) removes the restore token from the address bar and replaces the history entry, so the secret is not left in the visible URL or browser history.
// The cancelled flag avoids updating the page if the reader leaves while Convex is responding.
// The explicit result type says: “Convex either returned the blog ID, purchase ID, and access token, or returned null because the link couldn’t be redeemed.”

    const params = new URLSearchParams(search);
    const restorePurchaseIdParam = params.get("restorePurchaseId");
    const restoreTokenParam = params.get("restoreToken");
    const hasRestoreParams = params.has("restorePurchaseId") || params.has("restoreToken");

    if (!hasRestoreParams) return;

    const cleanUrl = blogId
      ? `/blog?id=${encodeURIComponent(blogId)}`
      : "/blog";

    if (!blogId || !restorePurchaseIdParam || !restoreTokenParam) {
      setPurchaseMessage("This restore link is incomplete.");
      navigate(cleanUrl, {replace:true});
      return;
    }

    let cancelled = false;

    const redeemLink = async (): Promise<void> => {
      setIsCheckingPurchase(true);
      setPurchaseMessage("Verifying your restore link...");

      try {
        const restorePurchaseId: Id<"blogPurchases"> = restorePurchaseIdParam as Id<"blogPurchases">;
        const result: {
          blogId: Id<"blogs">;
          purchaseId: Id<"blogPurchases">;
          accessToken: string;
        } | null = await redeemBlogRestore({
          purchaseId: restorePurchaseId,
          restoreToken: restoreTokenParam,
        });

        if (cancelled) return;

        if (result === null) {
          setPurchaseMessage("This restore link is invalid, expired or already used. Request a new one.");
          navigate(cleanUrl, {replace: true});
          return;
        }

        setPurchaseId(result.purchaseId);
        setAccessToken(result.accessToken);

        let tokenSavedForReload = true;

        try {
          localStorage.setItem(`blog-purchase:${result.blogId}`, result.purchaseId);
          localStorage.setItem(`blog-access:${result.blogId}`, result.accessToken);
        } catch {
          tokenSavedForReload = false;
        }

        const content = await getPurchasedBlogContent({
          blogId: result.blogId,
          purchaseId: result.purchaseId,
          accessToken: result.accessToken,
        });

        if (cancelled) return;

        if (content === null) {
          setPurchaseMessage("The link was verified, but the article could not be loaded. Request a new one.");
          navigate(
            `/blog?id=${encodeURIComponent(result.blogId)}`,
            {
              replace: true,
            }
          );
          return;
        }

        setPaidContent({
          blogId: result.blogId,
          paragraphs: content.content,
          richContentHtml: content.richContentHtml,
        });

        setPurchaseMessage(
          tokenSavedForReload
            ? "Email verified. Your article is restored on this device."
            : "Article restored for now, but this browser could not save access for a reload.",
        );

        navigate(`/blog?id=${encodeURIComponent(result.blogId)}`, {
          replace: true,
        });
      } catch (error) {
        if (!cancelled) {
          setPurchaseMessage(error instanceof Error
            ? error.message
            : "Could not verify the restore link. Try opening it again.",
          );
        }
      } finally {
        if (!cancelled) setIsCheckingPurchase(false);
      }
    };
  

    void redeemLink();

    return ()=>{
      cancelled=true;
    };
  
  
}, [blogId, search, navigate, redeemBlogRestore, getPurchasedBlogContent,]
);

  const startBlogPurchase = useAction(api.iotecPayActions.startBlogPurchase);


  // Ask convex for that blog
  const blog = useQuery(
    api.blogs.getPublishedById,
    blogId ? { id: blogId as Id<'blogs'> } : 'skip',
  );
  // The 'skip' tells Convex “don’t run this query until we have an ID.”
  // The Id type tells TypeScript what kind of ID the query expects.
  // The query also checks the ID on Convex’s side.

  const handleStartPurchase = async (): Promise<void> => {
    if (!blog || blog.status !== "published" || blog.isFree) return;

    const validation = blogPurchaseInputSchema.safeParse({
      buyerEmail,
      payer: phoneNumber,
    });

    if (!validation.success) {
      setBuyerEmailError(
        validation.error.issues.find((issue) => issue.path[0] === "buyerEmail")
          ?.message ?? null,
      );
      setPhoneNumberError(
        validation.error.issues.find((issue) => issue.path[0] === "payer")
          ?.message ?? null,
      );
      setPurchaseMessage("");
      return;
    }

    setBuyerEmailError(null);
    setPhoneNumberError(null);
    setIsStartingPurchase(true);
    setPurchaseMessage("Starting ITX staging request...");

    // The try block sends the data to Convex.
    // Convex creates the purchase and calls Iotec.
    // The catch block shows an error;
    // finally always re-enables the button.
    // The backend still validates the email,
    // test number, amount, and staging configuration,
    // so the browser isn’t trusted to enforce payment rules.
    try {
      const result = await startBlogPurchase({
        blogId: blog._id,
        buyerEmail: validation.data.buyerEmail,
        payer: validation.data.payer,
      });

      setPurchaseId(result.purchaseId);
      setAccessToken(result.accessToken);

      try {
        localStorage.setItem(`blog-purchase:${blog._id}`, result.purchaseId);
        localStorage.setItem(`blog-access:${blog._id}`, result.accessToken);
      } catch {
        setPurchaseMessage(
          "The test request started, but this browser could not have access. Keep this page open."
        );
        return;
      }
      setPurchaseMessage(
        `Iotec status: ${result.status}. This is a staging test; the article is not unlocked yet.`,
      );
    } catch (error) {
      setPurchaseMessage(
        error instanceof ConvexError && typeof error.data === "string"
          ? error.data
          : "Could not start the test request. Check the details and try again.",
      );
    } finally {
      setIsStartingPurchase(false);
    }
  };

//   What this handler below does:
// Checks the blog: !blog means it hasn’t loaded; a free blog doesn’t need purchase restoration.
// Cleans the email: trim() removes accidental spaces around it.
// Calls Convex: blog._id identifies this article; the email tells the backend which purchase to look for.
// Shows a neutral message: it doesn’t tell a stranger whether that email has bought the article.
// Handles errors and loading: catch displays a failure, and finally always re-enables the button.
// The explicit Promise<void> means “this async function finishes without returning a value.” The Convex action itself also returns null; its job is sending the request, not giving the page purchase data.
const handleRequestRestore = async (): Promise<void> => {
  if (!blog || blog.isFree) return;

  const email = buyerEmail.trim();

  if (!email) {
    setPurchaseMessage("Enter the email address used for your purchase.");
    return;
  }

  setIsRequestingRestore(true);
  setPurchaseMessage('Requesting a restore link...');

  try {
    await requestBlogRestore({
      blogId: blog._id,
      buyerEmail: email,
    });

    setPurchaseMessage("If a successful purchase matches this email, a restore link has been sent. Check your email.");
  } catch (error) {
    setPurchaseMessage(error instanceof Error ? error.message : "Could not request a restore link.");
  } finally {
    setIsRequestingRestore(false);
  }
};

  const handleCheckPurchaseStatus = async (): Promise<void> => {
    // This sends the saved purchase ID to Convex. Convex checks Iotec and returns the status; the page displays the result. Notice that even a successful payment does not unlock the article yet.
    if (!purchaseId) return;

    setIsCheckingPurchase(true);
    setPurchaseMessage("Checking payment status...");

    try {
      const status: "pending" | "succeeded" | "failed" =
        await checkPurchaseStatus({ purchaseId });

      if (status === "succeeded") {
        if (!blog || !accessToken) {
          setPurchaseMessage("Payment confirmed, but this browser has no saved access token.");
          return;
        }

        const content = await getPurchasedBlogContent({
          blogId: blog._id,
          purchaseId,
          accessToken,
        });

        if (content === null) {
          setPurchaseMessage("Payment is confirmed, but this token is invalid or expired.");
          return;
        }

        setPaidContent({
          blogId: blog._id,
          paragraphs: content.content,
          richContentHtml: content.richContentHtml,
        });
        setPurchaseMessage("Payment confirmed. The full article is unlocked.");
      } else if (status === "failed") {
        setPurchaseMessage("The payment did not succeed.");
      } else {
        setPurchaseMessage("Payment is still pending. Check again in a little while.");
      }
    } catch (error) {
      setPurchaseMessage(
        error instanceof Error ? error.message : "Could not check the payment status.",
      );
    } finally {
      setIsCheckingPurchase(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col items-start py-12">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => navigate(PATHS.LANDING)}
        className="px-3.5 py-1.5 text-xs font-medium shadow-2xs"
      >
        <ArrowLeft aria-hidden="true" className="size-3.5 text-muted-foreground" />
        <span>Back to Landing</span>
      </Button>

      <div className="my-auto w-full py-16">
        {!blogId ? (
          <p className="text-sm text-muted-foreground">Please select a blog</p>
        ) : blog === undefined ? (
          <p className="text-sm text-muted-foreground">Loading blog...</p>
        ) : blog === null ? (
          <p className="text-sm text-muted-foreground">
            Blog not found or unavailable.
          </p>
        ) : (
          <article className="mx-auto w-full max-w-3xl">
            {blog.coverImageUrl && (
              <img src={blog.coverImageUrl} alt={blog.title} className="mb-8 aspect-[4/3] w-full rounded-xl object-cover" />
            )}
            <p className="text-sm text-muted-foreground">{blog.category}</p>
            <h1 className="mt-2 font-serif text-3xl font-normal tracking-tight text-foreground">
              {blog.title}
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              {blog.publishedAt === undefined
                ? "Date not set"
                : new Date(blog.publishedAt).toLocaleDateString()}
              {" . "}
              {blog.readTimeMinutes} min read
            </p>
            <p className="mt-6 text-muted-foreground">{blog.description}</p>
            <div className="mt-8">
              {blog.isFree ?
                <ArticleBody
                  richContentHtml={blog.richContentHtml}
                  paragraphs={blog.content ?? []}
                />
                : paidContent !== null && paidContent.blogId === blog._id ? (
                  <ArticleBody
                    richContentHtml={paidContent.richContentHtml}
                    paragraphs={paidContent.paragraphs}
                  />
                ) : (<>
                  {/* teaser only if it isnt empty */}
                  {blog.previewContent && (
                    <p className="mb-6 leading-relaxed text-foreground">
                      {blog.previewContent}
                    </p>
                  )}

                  {/* unlock this article */}
                  <div className="relative mt-8 min-h-[28rem] overflow-hidden">
                    <div className="pointer-events-none absolute inset-0 overflow-hidden px-2 pt-2 opacity-60">
                      <div className="space-y-4 blur-[3px]">
                        <p className="text-sm leading-7 text-gray-700">{blog.previewContent}</p>
                        <p className="text-sm leading-7 text-gray-700">{blog.description}</p>
                        <p className="text-sm leading-7 text-gray-700">{blog.previewContent}</p>
                      </div>
                    </div>

                    <section className="relative z-10 mx-auto mt-10 max-w-xl rounded-2xl border bg-white p-6 shadow-xl" >
                      <div className="flex items-center justify-center gap-3">
                        <span aria-hidden="true" className="rounded-lg border p-2">🔒</span>
                        <h2 className="text-center font-serif text-xl">
                          Support Independent Writing &amp; Unlock Full Blog
                        </h2>
                      </div>

                      <p className="mx-auto mt-4 w-fit rounded-full border border-amber-300 px-4 py-2 text-xs uppercase tracking-wide">
                        One-time reader contribution
                        <strong className="ml-3 text-sm">
                          ITX {blog.priceAmount.toLocaleString()}
                        </strong>
                      </p>

                      <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                        {blog.status === "published" && (<button type="button" aria-pressed={blog.status === "published" && accessMode === "new"} onClick={() => setAccessMode("new")} className={`rounded-lg px-3 py-2 text-xs ${blog.status === "published" && accessMode === "new" ? "bg-white shadow-sm" : "text-muted-foreground"
                          }`}>
                          New Access (Mobile Money)
                        </button>)}

                        <button type="button" aria-pressed={accessMode === "restore"} onClick={() => setAccessMode("restore")} className={`rounded-lg px-3 py-2 text-xs ${accessMode === "restore" ? "bg-white shadow-sm" : "text-muted-foreground"
                          }`}>
                          Returning Reader (Restore)
                        </button>

                      </div>

                      { blog.status === "published" && accessMode === "new" ?
                        // left side of this ternary
                        (
                          <div className="mt-5 grid gap-4 sm:grid-cols-2">
                            <div>
                              <label htmlFor="buyer-email" className="block text-xs font-medium">
                                Your Email Address
                              </label>
                              <input type="email"
                                id="buyer-email"
                                autoComplete="email"
                                value={buyerEmail}
                                onChange={(event) => {
                                  setBuyerEmail(event.target.value);
                                  setBuyerEmailError(null);
                                }}
                                aria-invalid={buyerEmailError !== null}
                                className="mt-2 h-10 w-full rounded-lg border bg-card px-3 text-sm"
                                placeholder="you@example.com"
                              />
                              {buyerEmailError !== null && (
                                <p className="mt-1 text-[11px] text-red-700" role="alert">
                                  {buyerEmailError}
                                </p>
                              )}
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                Used for your purchase record.
                              </p>
                            </div>

                            <div>
                              <label htmlFor="demo-phone" className="block text-xs font-medium">
                                IotecPay test number
                              </label>
                              <input type="tel"
                                id="demo-phone"
                                inputMode="numeric"
                                value={phoneNumber}
                                onChange={(event) => {
                                  setPhoneNumber(event.target.value);
                                  setPhoneNumberError(null);
                                }}
                                aria-invalid={phoneNumberError !== null}
                                className="mt-2 h-10 w-full rounded-lg border bg-card px-3 text-sm"
                                placeholder="0111777770" />

                              {phoneNumberError !== null && (
                                <p className="mt-1 text-[11px] text-red-700" role="alert">
                                  {phoneNumberError}
                                </p>
                              )}
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                For this ITX test, use 0111777770-0111777779.
                              </p>
                            </div>
                            {/* The button now calls handleStartPurchase, which calls your Convex action. Disabling it after a purchase ID is returned helps prevent accidentally starting another test request.
The status message displays the action’s initial result. Pending still means “wait and check,” not “paid and unlocked.” */}
                            <Button
                              type="button"
                              disabled={isStartingPurchase || Boolean(purchaseId)}
                              onClick={handleStartPurchase}
                              className="mt-1 h-10 w-full sm:col-span-2">
                              {isStartingPurchase ? "Starting test..." : "Pay via Mobile Money & Read Now."}
                            </Button>

                            {purchaseId && (
                              <Button
                                type="button"
                                variant="outline"
                                disabled={isCheckingPurchase}
                                onClick={handleCheckPurchaseStatus}
                                className="w-full sm:col-span-2">
                                {isCheckingPurchase ? "Checking..." : "Check payment status"}
                              </Button>
                            )}

                            <p className="text-xs text-muted-foreground sm:col-span-2">
                              Test prompt: this is a staging demonstration, not a live payment.
                            </p>
                          </div>

                        )
                        :
                        // right side of this ternary
                        (
                          <div className="mt-5 grid gap-4">
                            <div>
                              <label htmlFor="restore-email" className="block text-xs font-medium">
                                Email used for your purchase
                              </label>
                              <input type="email" id="restore-email" autoComplete="email" value={buyerEmail} onChange={(event) => setBuyerEmail(event.target.value)} className="mt-2 h-10 w-full rounded-lg border bg-card px-3 text-sm" placeholder="you@example.com" />
                              <p className="mt-1 text-[11px] text-muted-foreground">
                                We'll send a one-time link if we find a successful purchase for this blog.
                              </p>
                            </div>

                            <Button type="button" disabled={isRequestingRestore || !buyerEmail.trim()} onClick={handleRequestRestore} className="w-full">
                              {isRequestingRestore ? "Sending..." : "Email me a restore link"}
                            </Button>
                          </div>
                        )}

                      {purchaseMessage && (
                        <p className="mt-4 text-center text-sm" role="status">
                          {purchaseMessage}
                        </p>
                      )}

                      {purchaseId && (
                        <p className="mt-2 text-center text-xs text-muted-foreground">
                          Purchase request saved. We'll use it to check the payment status.
                        </p>
                      )}
                    </section>
                  </div>
                </>

                )}
            </div>
          </article>
        )}
      </div>
    </div>
  )
};