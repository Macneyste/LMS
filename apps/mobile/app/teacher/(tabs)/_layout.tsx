import { ClipboardList, House, UserRound, Video } from "lucide-react-native";
import { RoleTabs } from "@/components/role-layout";

export default function TeacherTabs() {
  return (
    <RoleTabs
      tabs={[
        { name: "index", title: "Home", icon: House },
        { name: "classes", title: "Classes", icon: Video },
        { name: "assignments", title: "Assignments", icon: ClipboardList },
        { name: "profile", title: "Profile", icon: UserRound },
      ]}
    />
  );
}
