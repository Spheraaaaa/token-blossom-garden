import { toast } from "@/hooks/use-toast";

// What the visitor is told when something fails. Two rules:
//  - the message names what did not happen, not a guess at why;
//  - "no connection" is said only when the connection is what failed.

const NO_CONNECTION = "No connection to the server. Check your internet and try again.";

const messageOf = (error: unknown): string => {
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) return String((error as { message: unknown }).message ?? "");
  return "";
};

/** True when the request never reached the server, as opposed to the server refusing it */
export const isConnectionError = (error?: unknown) => {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(messageOf(error));
};

/** The text for a failed action: the connection, when that is the cause, otherwise `fallback` */
export const failureText = (error: unknown, fallback: string) => (isConnectionError(error) ? NO_CONNECTION : fallback);

/** An error toast for an action that did not go through */
export const notifyFailure = (title: string, fallback: string, error?: unknown) =>
  toast({ title, description: failureText(error, fallback), variant: "destructive" });

// The sign-in service answers in its own words ("Invalid login credentials"). These are
// the answers a visitor can do something about, said plainly.
const AUTH_ERRORS: [RegExp, string | ((match: RegExpMatchArray) => string)][] = [
  [/invalid login credentials/i, "The email or password is incorrect."],
  [/email not confirmed/i, "This email is not confirmed yet. Open the link in the message we sent you."],
  [/already (been )?registered|already exists/i, "An account with this email already exists."],
  [/rate limit|too many requests|for security purposes/i, "Too many attempts. Wait a minute and try again."],
  [/at least (\d+) characters/i, (match) => `The password is too short. Use at least ${match[1]} characters.`],
  [/different from the old password/i, "The new password must differ from the current one."],
  [/weak|easy to guess|pwned/i, "This password is too easy to guess. Choose a stronger one."],
  [/signups? (are |is )?(not allowed|disabled)/i, "Registration is closed right now."],
  [/validate email|invalid.*email|email.*invalid/i, "This email address is not valid."],
  [/session.*(missing|expired|not found)|jwt expired|not authenticated/i, "Your session has ended. Sign in again."],
];

/** A sign-in service error in plain words, or `fallback` when it is not one the visitor can act on */
export const authErrorText = (error: unknown, fallback: string) => {
  if (isConnectionError(error)) return NO_CONNECTION;
  const message = messageOf(error);
  for (const [pattern, text] of AUTH_ERRORS) {
    const match = message.match(pattern);
    if (match) return typeof text === "function" ? text(match) : text;
  }
  return fallback;
};

const SERVER_SIDE = "Something went wrong on our side. Please try again.";

const error = (title: string, description: string) => toast({ title, description, variant: "destructive" });
const success = (title: string, description: string) => toast({ title, description, variant: "success" });

export const notifications = {
  success: {
    logout: () => success("Signed out", "You have been signed out of your account."),
    avatarUploaded: () => success("Picture updated", "Your new profile picture is saved."),
    verificationSubmitted: () => success("Documents submitted", "Your documents were sent for review."),
    bidAccepted: () => success("Bid accepted", "The sale is complete. The proceeds are on hold in your wallet."),
    bidDeclined: () => success("Bid declined", "The bid has been removed."),
    nftCreated: () => success("NFT created", "Your NFT was added to the marketplace."),
  },

  error: {
    // Signing in and registering
    loginFailed: (cause?: unknown) => error("Couldn't sign you in", authErrorText(cause, SERVER_SIDE)),
    registrationFailed: (cause?: unknown) => error("Account not created", authErrorText(cause, SERVER_SIDE)),
    signOutFailed: (cause?: unknown) =>
      notifyFailure("Couldn't sign you out", "You are still signed in. Please try again.", cause),
    rateLimitExceeded: () =>
      error("Too many attempts", "That was 5 attempts in 5 minutes. Wait a few minutes and try again."),
    invalidEmail: () => error("Check the email address", "It should look like name@example.com."),
    weakPassword: (reason?: string) =>
      error(
        "Password too weak",
        reason
          ? `${reason}.`
          : "Use at least 8 characters with an uppercase letter, a lowercase letter, a number and a special character.",
      ),
    passwordMismatch: () => error("Passwords don't match", "Type the same password in both fields."),
    termsNotAccepted: () => error("Agreements not accepted", "Turn on all three agreements to create an account."),
    authRequired: () => error("Sign in first", "You need to be signed in to do this."),

    /** The clipboard refused: the text is shown so it can be copied by hand */
    copyFailed: (text: string) =>
      error("Couldn't copy", `Your browser blocked the clipboard. Copy it by hand: ${text}`),

    // Profile
    profileLoadFailed: (cause?: unknown) =>
      notifyFailure("Profile not loaded", "We couldn't load your profile. Reload the page to try again.", cause),
    avatarUploadFailed: (cause?: unknown) =>
      notifyFailure("Picture not uploaded", "The picture wasn't saved. Try again, or try a smaller image.", cause),
    verificationNotStarted: (cause?: unknown) =>
      notifyFailure("Verification not started", "We couldn't open the verification form. Please try again.", cause),
    verificationStatusNotRefreshed: (cause?: unknown) =>
      notifyFailure(
        "Status not refreshed",
        "Your document was uploaded, but we couldn't refresh the verification status. Reload the page to see it.",
        cause,
      ),

    // NFTs and bids
    nftsLoadFailed: (cause?: unknown) =>
      notifyFailure("NFTs not loaded", "We couldn't load your NFTs. Reload the page to try again.", cause),
    bidsLoadFailed: (cause?: unknown) =>
      notifyFailure("Bids not loaded", "We couldn't load the bids. Reload the page to try again.", cause),
    saleCancelFailed: (cause?: unknown) =>
      notifyFailure("Sale not cancelled", "The NFT is still listed. Please try again.", cause),
    priceUpdateFailed: (cause?: unknown) =>
      notifyFailure("Price not updated", "The NFT keeps its previous price. Please try again.", cause),

    // Creating an NFT
    createNotAllowed: () =>
      error(
        "Creating NFTs is locked",
        "It opens after a completed deposit or purchase, or with at least 1 ETH on your balance.",
      ),
    invalidNftPrice: () => error("Check the price", "Enter a price above 0 and up to 1,000,000 ETH."),
    nftDetailsMissing: () => error("Name and creator are required", "Fill in both fields to create the NFT."),
    imageRejected: (reason?: string) =>
      error("Image not accepted", reason ?? "Use a JPEG, PNG, GIF or WebP image under 10 MB."),
    nftCreateFailed: (cause?: unknown) =>
      notifyFailure("NFT not created", "The NFT wasn't saved. Please try again.", cause),
  },
};
