import { BookOpen, House, UserRound, Users } from "lucide-react-native";
import { RoleTabs } from "@/components/role-layout";

export default function AdminTabs() {
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Home", icon: House },
        { name: "users", title: "Users", icon: Users },
        { name: "courses", title: "Courses", icon: BookOpen },
        { name: "profile", title: "Profile", icon: UserRound },
      ]}
    />
  );
}
