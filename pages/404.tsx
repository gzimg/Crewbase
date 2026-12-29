import ErrorScreen from "@/components/errorscreen";

export default function NotFound() {
  return <ErrorScreen code="404" title="Page not found" text="This page doesn’t exist, or it has moved. Check the link, or head back to somewhere familiar." />;
}
