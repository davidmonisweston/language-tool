import EmailForm from "../EmailForm";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return <EmailForm mode="signIn" callbackFailed={error === "auth_callback_failed"} />;
}
