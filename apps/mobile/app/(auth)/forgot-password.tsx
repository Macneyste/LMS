import { useState } from "react";
import { Controller } from "react-hook-form";
import { View } from "react-native";
import { forgotPasswordSchema, resetPasswordSchema } from "@learnova/validation";
import { PASSWORD_RULES } from "@learnova/constants";
import { Screen } from "@/components/screen";
import { Banner, Body, Button, Input } from "@/components/ui";
import { api } from "@/lib/api";
import { err, useApiForm } from "@/lib/forms";
import { router } from "expo-router";

/** Request a 6-digit code by email, then set a new password with it. */
export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState<string | null>(null);
  return (
    <Screen title={email ? "Reset password" : "Forgot password"} back>
      {email ? <ResetForm email={email} /> : <RequestForm onSent={setEmail} />}
    </Screen>
  );
}

function RequestForm({ onSent }: { onSent: (email: string) => void }) {
  const form = useApiForm(forgotPasswordSchema, { defaultValues: { email: "" } });
  const onSubmit = form.submit(async ({ email }) => {
    await api.auth.forgotPassword(email);
    onSent(email);
  });
  return (
    <View className="gap-4">
      <Body>Enter your account email. If it exists, we will send a 6-digit code to reset your password.</Body>
      <Banner state={form.status} />
      <Controller
        control={form.control}
        name="email"
        render={({ field }) => (
          <Input label="Email" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={err(form, "email")} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        )}
      />
      <Button onPress={() => void onSubmit()} loading={form.formState.isSubmitting}>
        Send code
      </Button>
    </View>
  );
}

function ResetForm({ email }: { email: string }) {
  const form = useApiForm(resetPasswordSchema, { defaultValues: { email, code: "", password: "", confirmPassword: "" } });
  const onSubmit = form.submit(async (values) => {
    await api.auth.resetPassword(values);
    router.replace("/login");
  });
  return (
    <View className="gap-4">
      <Body>{`We sent a code to ${email}. It expires shortly.`}</Body>
      <Banner state={form.status} />
      <Controller
        control={form.control}
        name="code"
        render={({ field }) => (
          <Input label="6-digit code" value={field.value ?? ""} onChangeText={field.onChange} onBlur={field.onBlur} error={err(form, "code")} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" />
        )}
      />
      <Controller
        control={form.control}
        name="password"
        render={({ field }) => (
          <Input
            label="New password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err(form, "password")}
            secureTextEntry
            autoComplete="new-password"
            placeholder={`At least ${PASSWORD_RULES.minLength} characters`}
          />
        )}
      />
      <Controller
        control={form.control}
        name="confirmPassword"
        render={({ field }) => (
          <Input label="Confirm password" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={err(form, "confirmPassword")} secureTextEntry autoComplete="new-password" />
        )}
      />
      <Button onPress={() => void onSubmit()} loading={form.formState.isSubmitting}>
        Reset password
      </Button>
    </View>
  );
}
