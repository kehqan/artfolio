import { AvailableNearYou } from "../AvailableNearYou";

export default async function AvailableInCityPage(props: { params: Promise<{ city: string }> }) {
  const params = await props.params;
  return <AvailableNearYou slug={decodeURIComponent(params.city).toLowerCase()} />;
}
