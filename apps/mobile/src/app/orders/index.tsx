import { ScrollView } from "react-native";
import { OrderList } from "@/components/order-list";

export default function OrdersScreen() {
  return <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}><OrderList /></ScrollView>;
}
