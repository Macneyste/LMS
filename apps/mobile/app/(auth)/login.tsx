import { Controller } from "react-hook-form";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "expo-router";
import { GraduationCap } from "lucide-react-native";
import { loginSchema } from "@learnova/validation";
import { Banner, Body, Button, Input, Title } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { err, useApiForm } from "@/lib/forms";

const schema = loginSchema.pick({ email: true, password: true });

export default function LoginScreen() {
  const signIn = useAuth((s) => s.signIn);
  const expired = useAuth((s) => s.status === "expired");
  const form = useApiForm(schema, { defaultValues: { email: "", password: "" } });

  // Navigation happens in the auth layout once the signed-in user is set.
  const onSubmit = form.submit(async ({ email, password }) => {
    await signIn(email, password);
  });

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
        <ScrollView contentContainerClassName="flex-grow justify-center px-6 py-10" keyboardShouldPersistTaps="handled">
          <View className="mb-8 items-center gap-3">
            <View className="h-16 w-16 items-center justify-center rounded-[20px] bg-primary">
              <GraduationCap color="#fff" size={32} />
            </View>
            <Text className="font-extrabold text-[26px] text-ink">Learnova</Text>
          </View>
          <Title>Welcome back</Title>
          <Body className="mb-6 mt-1">Sign in to continue learning.</Body>
          <View className="gap-4">
            {expired && !form.status ? <Banner state={{ ok: false, message: "Your session has ended. Please sign in again." }} /> : null}
            <Banner state={form.status} />
            <Controller
              control={form.control}
              name="email"
              render={({ field }) => (
                <Input
                  label="Email"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={err(form, "email")}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  placeholder="you@learnova.edu"
                  textContentType="emailAddress"
                />
              )}
            />
            <Controller
              control={form.control}
              name="password"
              render={({ field }) => (
                <Input
                  label="Password"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={err(form, "password")}
                  secureTextEntry
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  textContentType="password"
                  onSubmitEditing={() => void onSubmit()}
                />
              )}
            />
            <Link href="/forgot-password" asChild>
              <Pressable accessibilityRole="link" className="self-end" hitSlop={8}>
                <Text className="font-medium text-[13px] text-primary">Forgot password?</Text>
              </Pressable>
            </Link>
            <Button onPress={() => void onSubmit()} loading={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
