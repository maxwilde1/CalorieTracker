// Shares the daily goals between the tabs.
//
// The Today tab needs the goals (for the progress bars), the Summary tab
// needs them (for the goal line) and the Settings tab changes them.
// A React "context" lets them all read the same value without passing it
// down by hand. The provider is only shown while the user is logged in, so
// the goals disappear automatically when logging out.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import { getGoals, type Goals } from '@/lib/supabase';

type GoalsContextValue = {
  goals: Goals;                      // the current goals (null = not set)
  setGoals: (goals: Goals) => void;  // used by Settings after saving
  reloadGoals: () => Promise<void>;  // loads the goals again
};

// The context starts empty (null); the provider below fills it in
const GoalsContext = createContext<GoalsContextValue | null>(null);

export function GoalsProvider({ children }: { children: ReactNode }) {

  const [goals, setGoals] = useState<Goals>({
    calorie_goal: null,
    protein_goal_g: null,
  });

  // useCallback keeps the same function between redraws
  const reloadGoals = useCallback(async () => {

    const saved = await getGoals();

    // null means the request failed: keep what we have
    if (saved) setGoals(saved);

  }, []);

  // Load the goals once, when the provider first appears
  useEffect(() => {
    reloadGoals();
  }, [reloadGoals]);

  return (
    <GoalsContext.Provider value={{ goals, setGoals, reloadGoals }}>
      {children}
    </GoalsContext.Provider>
  );
}

// The hook the screens call to read the goals
export function useGoals() {

  const value = useContext(GoalsContext);

  if (!value) {
    throw new Error('useGoals must be used inside a GoalsProvider');
  }

  return value;
}
