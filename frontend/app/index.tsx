import React from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/auth';
import { LoadingScreen } from '../src/Loading';

export default function Index() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen message="AnimeX Pro" />;
  if (!user) return <Redirect href="/auth/login" />;
  return <Redirect href="/(tabs)/home" />;
}
