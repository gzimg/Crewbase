import ErrorScreen from "@/components/errorscreen";

export default function AccessDenied() {
  return <ErrorScreen code="403" title="You can’t open this page" text="You don’t have permission to see this. If you think you should, ask an admin of your workspace." />;
}
