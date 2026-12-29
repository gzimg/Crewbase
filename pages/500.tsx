import ErrorScreen from "@/components/errorscreen";

export default function ServerError() {
  return <ErrorScreen code="500" title="Something went wrong" text="Crewbase hit a problem on our side. Try again in a moment, or go back to where you were." />;
}
