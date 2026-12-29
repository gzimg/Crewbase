import { NextPage } from "next";
import { SOURCE_URL } from "@/utils/source";
import { useForm, FormProvider, SubmitHandler } from "react-hook-form";
import React, { useEffect, useState, useRef } from "react";
import { useRecoilState } from "recoil";
import { loginState } from "@/state";
import { themeState } from "@/state/theme";
import Button from "@/components/button";
import Router, { useRouter } from "next/router";
import axios from "axios";
import Input from "@/components/input";
import Link from "next/link";
import DiscordLoginButton from "@/components/discordlogin";
import BlockField from "@/components/blockfield";
import { preloadWorkspace, workspaceHome, workspaceIdFromPath } from "@/lib/workspacePreload";
import ThemeToggle from "@/components/ThemeToggle";
import { Dialog } from "@headlessui/react";
import { IconX } from "@tabler/icons-react";
import { OAuthAvailable } from "@/hooks/useOAuth";
import toast from "react-hot-toast";

type LoginForm = { username: string; password: string };
type SignupForm = {
  username: string;
  password: string;
  verifypassword: string;
  agree: boolean;
};

const Login: NextPage = () => {
  const [login, setLogin] = useRecoilState(loginState);
  const { isAvailable: isOAuth, oauthOnly } = OAuthAvailable();
  const router = useRouter();

  const loginMethods = useForm<LoginForm>();
  const signupMethods = useForm<SignupForm>();

  const {
    register: regLogin,
    handleSubmit: submitLogin,
    setError: setErrLogin,
  } = loginMethods;
  const {
    register: regSignup,
    handleSubmit: submitSignup,
    setError: setErrSignup,
    getValues: getSignupValues,
  } = signupMethods;

  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  // The landing page's "Create an account" link opens the sign-up tab
  useEffect(() => {
    if (router.isReady && router.query.mode === "signup" && !oauthOnly) setMode("signup");
  }, [router.isReady, router.query.mode, oauthOnly]);
  const [signupStep, setSignupStep] = useState<0 | 1 | 2>(0);
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationError, setVerificationError] = useState<string | null>(
    null
  );
  const [showPassword, setShowPassword] = useState(false);
  const [showCopyright, setShowCopyright] = useState(false);
  const [suspendedMessage, setSuspendedMessage] = useState<string | null>(null);
  const [usernameCheckLoading, setUsernameCheckLoading] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(
    null
  );

  const usernameCheckTimeout = useRef<NodeJS.Timeout | null>(null);
  const [theme] = useRecoilState(themeState);
  const [mounted, setMounted] = useState(false);
  const isDarkModeRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const isDark = theme === "dark";
    isDarkModeRef.current = isDark;
  }, [mounted, theme]);

  useEffect(() => {
    if (!router.isReady) return;

    const error = router.query.error as string;
    if (error) {
      let message = 'An error occurred during login.';
      let isSuspended = false;
      switch (error) {
        case 'access_denied':
          message = 'Access denied. Your account has been blocked from accessing this system.';
          isSuspended = true;
          break;
        case 'oauth_error':
          message = 'OAuth authentication failed. Please try again.';
          break;
        case 'missing_params':
          message = 'Missing required authentication parameters.';
          break;
        case 'state_mismatch':
          message = 'Security verification failed. Please try logging in again.';
          break;
        case 'config_error':
          message = 'Server configuration error. Please contact an administrator.';
          break;
        case 'invalid_user':
          message = 'Invalid user information received from Roblox.';
          break;
        case 'database_error':
          message = 'Database error during login. Please try again.';
          break;
        case 'oauth_failed':
          message = 'OAuth authentication failed. Please check your credentials and try again.';
          break;
        case 'registrations_closed':
          message = 'New sign-ups are closed right now. Please try again later.';
          break;
        case 'discord_not_linked':
          message = 'That Discord account isn’t linked to Crewbase yet. Log in with Roblox or your password first, then link Discord on your account page.';
          break;
        case 'discord_failed':
        case 'discord_cancelled':
          message = 'Discord sign-in didn’t finish. Please try again.';
          break;
        case 'discord_unavailable':
          message = 'Discord sign-in isn’t set up on this site yet.';
          break;
        case 'account_suspended':
          message = 'Your account has been suspended. Please contact support for an appeal.';
          isSuspended = true;
          break;
      }

      if (isSuspended) {
        setSuspendedMessage(message);
      } else {
        toast.error(message, {
          duration: 6000,
          position: 'top-center',
        });
      }

      router.replace('/login', undefined, { shallow: true });
    }
  }, [router.isReady, router.query.error]);


  // Reset state when switching modes
  useEffect(() => {
    loginMethods.reset();
    signupMethods.reset();
    setVerificationError(null);
    setSignupStep(0);
    setLoading(false);
    setUsernameCheckLoading(false);
    setUsernameAvailable(null);
    if (usernameCheckTimeout.current) {
      clearTimeout(usernameCheckTimeout.current);
    }
  }, [mode]);

  useEffect(() => {
    return () => {
      if (usernameCheckTimeout.current) {
        clearTimeout(usernameCheckTimeout.current);
      }
    };
  }, []);

  const checkUsernameAvailability = async (username: string) => {
    if (!username || username.length < 2) {
      setUsernameAvailable(null);
      return;
    }

    setUsernameCheckLoading(true);
    setUsernameAvailable(null);
    try {
      await axios.post("/api/auth/checkUsername", { username });
      signupMethods.clearErrors("username");
      setUsernameAvailable(true);
    } catch (e: any) {
      const errorMessage = e?.response?.data?.error;
      if (errorMessage) {
        setErrSignup("username", {
          type: "custom",
          message: errorMessage,
        });
        setUsernameAvailable(false);
      }
    } finally {
      setUsernameCheckLoading(false);
    }
  };

  const onUsernameChange = (username: string) => {
    if (usernameCheckTimeout.current) {
      clearTimeout(usernameCheckTimeout.current);
    }

    signupMethods.clearErrors("username");
    setUsernameAvailable(null);

    usernameCheckTimeout.current = setTimeout(() => {
      checkUsernameAvailability(username);
    }, 800);
  };

  const onSubmitLogin: SubmitHandler<LoginForm> = async (data) => {
    setLoading(true);
    try {
      let req;
      try {
        req = await axios.post("/api/auth/login", data);
      } catch (e: any) {
        setLoading(false);
        if (e.response.status === 403) {
          const msg = e.response?.data?.error || 'Your account has been suspended.';
          setSuspendedMessage(msg);
          return;
        }
        if (e.response.status === 404) {
          setErrLogin("username", {
            type: "custom",
            message: e.response.data.error,
          });
          return;
        }
        if (e.response.status === 401) {
          // Only set error on password
          setErrLogin("password", {
            type: "custom",
            message: e.response.data.error,
          });
          return;
        }
        setErrLogin("username", {
          type: "custom",
          message: "Something went wrong",
        });
        setErrLogin("password", {
          type: "custom",
          message: "Something went wrong",
        });
        return;
      }
      const { data: res } = req;
      setLogin({ ...res.user, workspaces: res.workspaces });
      // Go straight to their workspace instead of stopping at the list first
      const target = workspaceHome(res.workspaces);
      preloadWorkspace(workspaceIdFromPath(target));
      Router.replace(target);
    } catch (e: any) {
      const msg = e.response?.data?.error || "Something went wrong";
      const status = e.response?.status;

      if (status === 404 || status === 401) {
        setErrLogin("username", { type: "custom", message: msg });
        if (status === 401)
          setErrLogin("password", { type: "custom", message: msg });
      } else {
        setErrLogin("username", { type: "custom", message: msg });
        setErrLogin("password", { type: "custom", message: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  const onSubmitSignup: SubmitHandler<SignupForm> = async ({
    username,
    password,
    verifypassword,
  }) => {
    if (password !== verifypassword) {
      setErrSignup("verifypassword", {
        type: "validate",
        message: "Passwords must match",
      });
      return;
    }
    setLoading(true);
    setVerificationError(null);
    try {
      // Start signup (get verification code)
      const { data } = await axios.post("/api/auth/signup/start", { username });
      setVerificationCode(data.code);
      setSignupStep(2);
    } catch (e: any) {
      setErrSignup("username", {
        type: "custom",
        message: e.response?.data?.error || "Unexpected error occurred.",
      });
    } finally {
      setLoading(false);
    }
  };

  const onVerifyAgain = async () => {
    setLoading(true);
    setVerificationError(null);

    const { password } = getSignupValues();

    try {
      const { data } = await axios.post("/api/auth/signup/finish", {
        password,
        code: verificationCode,
        acceptedTerms: getSignupValues("agree") === true,
      });
      if (data.success) Router.push("/workspaces");
      else setVerificationError("Verification failed. Please try again.");
    } catch (e: any) {
      const errorMessage =
        e?.response?.data?.error || "Verification not found. Please try again.";
      setVerificationError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const StepButtons = ({
    backStep,
    forwardLabel,
    onForward,
  }: {
    backStep?: () => void;
    forwardLabel: string;
    onForward: () => void;
  }) => (
    <div className="flex gap-4">
      {backStep && (
        <Button
          onPress={backStep}
          type="button"
          classoverride="flex-1"
          loading={loading}
          disabled={loading}
        >
          Back
        </Button>
      )}
      <Button
        onPress={onForward}
        classoverride="flex-1"
        loading={loading}
        disabled={loading}
      >
        {forwardLabel}
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f6f3] dark:bg-[#0c0f0d] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="relative flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="Crewbase home" className="flex items-center gap-2.5 text-zinc-950 dark:text-white">
            <img src="/crewbase-mark.svg" alt="" className="h-8 w-8 dark:hidden" />
            <img src="/crewbase-mark-white.svg" alt="" className="hidden h-8 w-8 dark:block" />
            <span className="font-display text-xl font-extrabold tracking-tight">Crewbase</span>
          </Link>
          <ThemeToggle round />
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
            <div className="w-full">
              <div className="w-full">
              {suspendedMessage && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/30">
                  <p className="text-center text-sm font-medium text-red-800 dark:text-red-200">
                    {suspendedMessage}
                  </p>
                </div>
              )}

              <div className="mb-8 inline-flex rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900" role="tablist">
                {["login", ...(oauthOnly ? [] : ["signup"])].map((m) => {
                  const isActive = mode === m;
                  return (
                    <button
                      key={m}
                      onClick={() => setMode(m as any)}
                      role="tab"
                      aria-selected={isActive}
                      className={`rounded-md px-4 py-1.5 text-sm font-medium ${
                        isActive
                          ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white"
                          : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                      }`}
                      type="button"
                      disabled={loading}
                    >
                      {m === "login" ? "Log in" : "Sign up"}
                    </button>
                  );
                })}
              </div>

              {mode === "login" && (
                <>
                  <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-white">
                    Welcome back
                  </h1>
                  <p className="mt-1.5 mb-7 text-[15px] text-zinc-500 dark:text-zinc-400">
                    Log in to get back to your staff team.
                  </p>

                  {!oauthOnly && (
                    <FormProvider {...loginMethods}>
                      <form
                        onSubmit={submitLogin(onSubmitLogin)}
                        className="mb-4 sm:mb-6 space-y-3 sm:space-y-5"
                        noValidate
                      >
                        <Input
                          label="Username"
                          placeholder="Username"
                          id="username"
                          {...regLogin("username", {
                            required: "This field is required",
                          })}
                        />
                        <Input
                          label="Password"
                          placeholder="Password"
                          type={showPassword ? "text" : "password"}
                          id="password"
                          {...regLogin("password", {
                            required: "This field is required",
                          })}
                        />
                        <div className="mb-1 sm:mb-2 flex items-center">
                          <input
                            id="show-password"
                            type="checkbox"
                            checked={showPassword}
                            onChange={() => setShowPassword((v) => !v)}
                            className="mr-2 rounded-md border-gray-300 transition focus:border-primary focus:ring-primary"
                          />
                          <label
                            htmlFor="show-password"
                            className="select-none text-sm text-zinc-600 dark:text-zinc-300"
                          >
                            Show password
                          </label>
                        </div>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <Link
                              href="/forgot-password"
                              className="text-sm font-medium text-primary hover:underline"
                            >
                              Forgot password?
                            </Link>
                            <Button
                              type="submit"
                              classoverride="rounded-lg px-6 py-2 text-sm"
                              loading={loading}
                              disabled={loading}
                            >
                              Log in
                            </Button>
                          </div>

                          {isOAuth && (
                            <>
                              <div className="text-center">
                                <div className="relative">
                                  <div className="absolute inset-0 flex items-center">
                                    <span className="w-full border-t border-zinc-900/10 dark:border-white/10" />
                                  </div>
                                  <div className="relative flex justify-center text-xs uppercase">
                                    <span className="bg-[#f5f6f3] px-3 text-zinc-500 dark:bg-[#0c0f0d] dark:text-zinc-400">
                                      Or
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="w-full">
                                <button
                                  type="button"
                                  onClick={() =>
                                    (window.location.href = "/api/auth/roblox/start")
                                  }
                                  disabled={loading}
                                  className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-crew-500 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-crew-600 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <img
                                    src="/roblox.svg"
                                    alt="Roblox"
                                    className="h-[18px] w-[18px] brightness-0 invert"
                                  />
                                  Continue with Roblox
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </form>
                    </FormProvider>
                  )}

                  {/* Discord login (for accounts that have linked Discord) */}
                  <DiscordLoginButton />

                  {isOAuth && oauthOnly && (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() =>
                          (window.location.href = "/api/auth/roblox/start")
                        }
                        disabled={loading}
                        className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-crew-500 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-crew-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <img
                          src="/roblox.svg"
                          alt="Roblox"
                          className="h-[18px] w-[18px] brightness-0 invert"
                        />
                        Continue with Roblox
                      </button>
                    </div>
                  )}
                </>
              )}

              {mode === "signup" && (
                <>
                  {signupStep === 0 && (
                    <>
                      <p className="mb-2 font-bold text-xl sm:text-3xl text-zinc-700 dark:text-white">
                        🔨 Create an account
                      </p>
                      <p className="mb-6 text-md text-zinc-600 dark:text-zinc-300">
                        Create a new account for Crewbase
                      </p>

                      {!oauthOnly && (
                        <FormProvider {...signupMethods}>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              setSignupStep(1);
                            }}
                            className="mb-6 space-y-5"
                            noValidate
                          >
                            <Input
                              label="Username"
                              placeholder="Username"
                              id="signup-username"
                              {...regSignup("username", {
                                required: "This field is required",
                                onChange: (e) => {
                                  regSignup("username").onChange(e);
                                  onUsernameChange(e.target.value);
                                },
                              })}
                            />
                            {usernameCheckLoading && (
                              <p className="mt-1 text-sm text-primary">
                                Checking username...
                              </p>
                            )}
                            {!usernameCheckLoading && usernameAvailable === true && (
                              <p className="mt-1 text-sm text-green-500">
                                ✓ User signup is available
                              </p>
                            )}
                            <div className="flex justify-end">
                              <Button
                                type="submit"
                                loading={loading}
                                disabled={
                                  loading ||
                                  usernameCheckLoading ||
                                  usernameAvailable !== true ||
                                  !!signupMethods.formState.errors.username
                                }
                              >
                                Continue
                              </Button>
                            </div>
                          </form>
                        </FormProvider>
                      )}

                      {isOAuth && (
                        <>
                          {!oauthOnly && (
                            <div className="mt-4">
                              <div className="relative">
                                <div className="absolute inset-0 flex items-center">
                                  <span className="w-full border-t border-zinc-900/10 dark:border-white/10" />
                                </div>
                                <div className="relative flex justify-center text-xs uppercase">
                                  <span className="bg-[#f5f6f3] px-3 text-zinc-500 dark:bg-[#0c0f0d] dark:text-zinc-400">
                                    Or
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="mt-4">
                            <button
                              type="button"
                              onClick={() =>
                                (window.location.href = "/api/auth/roblox/start")
                              }
                              disabled={loading}
                              className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-crew-500 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-crew-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <img
                                src="/roblox.svg"
                                alt="Roblox"
                                className="h-[18px] w-[18px] brightness-0 invert"
                              />
                              Sign up with Roblox
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}

                  {signupStep === 1 && (
                    <>
                      <p className="mb-2 font-bold text-xl sm:text-3xl text-zinc-700 dark:text-white">
                        🔒 Set a password
                      </p>
                      <p className="mb-6 text-md text-zinc-600 dark:text-zinc-300">
                        Choose a password for your new account
                      </p>

                      <FormProvider {...signupMethods}>
                        <form
                          onSubmit={submitSignup(onSubmitSignup)}
                          className="mb-6 space-y-5"
                          noValidate
                        >
                          <Input
                            label="Password"
                            placeholder="Password"
                            type="password"
                            id="signup-password"
                            {...regSignup("password", {
                              required: "Password is required",
                              minLength: {
                                value: 7,
                                message: "Password must be at least 7 characters",
                              },
                              pattern: {
                                value: /^(?=.*[0-9!@#$%^&*])/,
                                message:
                                  "Password must contain at least one number or special character",
                              },
                            })}
                          />
                          <Input
                            label="Verify password"
                            placeholder="Verify Password"
                            type="password"
                            id="signup-verify-password"
                            {...regSignup("verifypassword", {
                              required: "Please verify your password",
                              validate: (value) =>
                                value === getSignupValues("password") ||
                                "Passwords must match",
                            })}
                          />
                          <div>
                            <label className="flex items-start gap-3 text-sm text-zinc-600 dark:text-zinc-300">
                              <input
                                type="checkbox"
                                className="mt-0.5 h-4 w-4 rounded"
                                {...regSignup("agree", {
                                  required: "You need to be 13 or older and accept the terms to continue",
                                })}
                              />
                              <span>
                                I’m 13 or older, and I agree to the{" "}
                                <Link href="/terms" target="_blank" className="underline">Terms of Service</Link>{" "}
                                and{" "}
                                <Link href="/privacy" target="_blank" className="underline">Privacy Policy</Link>.
                              </span>
                            </label>
                            {signupMethods.formState.errors.agree && (
                              <p className="mt-1 text-sm text-red-500">{signupMethods.formState.errors.agree.message}</p>
                            )}
                          </div>
                          <div className="flex justify-between gap-2">
                            <Button
                              type="button"
                              classoverride="flex-1 rounded-md px-3 py-1 text-sm"
                              onPress={() => setSignupStep(0)}
                              disabled={loading}
                            >
                              Back
                            </Button>
                            <Button
                              type="submit"
                              classoverride="flex-1 rounded-md px-3 py-1 text-sm"
                              loading={loading}
                              disabled={loading}
                            >
                              Continue
                            </Button>
                          </div>

                          {isOAuth && (
                            <>
                              <div className="mt-4">
                                <div className="relative">
                                  <div className="absolute inset-0 flex items-center">
                                    <span className="w-full border-t border-zinc-900/10 dark:border-white/10" />
                                  </div>
                                  <div className="relative flex justify-center text-xs uppercase">
                                    <span className="bg-[#f5f6f3] px-3 text-zinc-500 dark:bg-[#0c0f0d] dark:text-zinc-400">
                                      Or
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="mt-4">
                                <button
                                  type="button"
                                  onClick={() =>
                                    (window.location.href =
                                      "/api/auth/roblox/start")
                                  }
                                  disabled={loading}
                                  className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-crew-500 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-crew-600 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <img
                                    src="/roblox.svg"
                                    alt="Roblox"
                                    className="h-[18px] w-[18px] brightness-0 invert"
                                  />
                                  Sign up with Roblox
                                </button>
                                <p className="mt-2 text-center text-xs text-zinc-500 dark:text-zinc-400">
                                  By signing up with Roblox, you confirm you’re 13 or older and agree to the{" "}
                                  <Link href="/terms" target="_blank" className="underline">Terms</Link> and{" "}
                                  <Link href="/privacy" target="_blank" className="underline">Privacy Policy</Link>.
                                </p>
                              </div>
                            </>
                          )}

                          <div className="mt-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                            <strong>Don't share your password.</strong>
                            <br />
                            <span>
                              Do not use the same password as your Roblox account.
                            </span>
                          </div>
                        </form>
                      </FormProvider>
                    </>
                  )}

                  {signupStep === 2 && (
                    <>
                      <p className="mb-2 font-bold text-xl sm:text-3xl dark:text-white">
                        Verify your account
                      </p>
                      <p className="mb-6 text-md text-zinc-600 dark:text-zinc-300">
                        Paste this code into your Roblox profile bio:
                      </p>
                      <p className="mb-4 select-all rounded bg-zinc-700 py-3 text-center font-mono text-white">
                        {verificationCode}
                      </p>
                      <div className="mb-4 space-y-1 text-sm text-zinc-500 dark:text-zinc-400">
                        <p>• Go to your Roblox profile</p>
                        <p>• Click "Edit Profile"</p>
                        <p>• Paste the code above into your Bio/About section</p>
                        <p>• Save your profile and click "Verify" below</p>
                      </div>
                      {verificationError && (
                        <p className="mb-4 text-center font-semibold text-red-500">
                          {verificationError}
                        </p>
                      )}
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          classoverride="flex-1"
                          onPress={() => setSignupStep(1)}
                          disabled={loading}
                        >
                          Back
                        </Button>
                        <Button
                          classoverride="flex-1"
                          loading={loading}
                          disabled={loading}
                          onPress={onVerifyAgain}
                        >
                          Verify
                        </Button>
                      </div>
                    </>
                  )}
                </>
              )}
              </div>
            </div>
        </div>

        <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-500">
          Crewbase is based on Firefli, Orbit and Tovy, and is open source under GPL-3.0.{" "}
          <Link href="/credits" className="underline hover:text-zinc-800 dark:hover:text-zinc-300">Credits</Link> ·{" "}
          <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-zinc-800 dark:hover:text-zinc-300">Source code</a>
        </p>
      </div>
      {/* The Crewbase block field, as on the landing page */}
      <div className="relative hidden overflow-hidden lg:block" aria-hidden="true">
        <BlockField look={theme === "light" ? "light" : "dark"} />
        <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-[#f5f6f3] to-transparent dark:from-[#0c0f0d]" />
        <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#f5f6f3] to-transparent dark:from-[#0c0f0d]" />
      </div>
    </div>
  );
};

export default Login;
