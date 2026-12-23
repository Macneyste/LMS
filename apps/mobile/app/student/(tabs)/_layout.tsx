import { CalendarClock, ClipboardList, House, UserRound } from "lucide-react-native";
import { RoleTabs } from "@/components/role-layout";

export default function StudentTabs() {
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Home", icon: House },
        { name: "planner", title: "Planner", icon: CalendarClock },
        { name: "assignments", title: "Assignments", icon: ClipboardList },
        { name: "profile", title: "Profile", icon: UserRound },
      ]}
    />
  );
}
