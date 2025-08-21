/**
 * Toast Test Helper - For testing concurrent toast scenarios
 * 
 * This utility helps simulate the concurrent scenarios that would trigger
 * multiple toasts in rapid succession, similar to real user actions.
 */

export interface TestToastScenario {
  name: string;
  description: string;
  actions: Array<{
    delay: number;
    message: string;
    isError?: boolean;
    isSuccess?: boolean;
    marketLogo?: string;
    priority?: 'high' | 'normal' | 'low';
  }>;
}

/**
 * Simulated concurrent scenarios based on actual app usage patterns
 */
export const TOAST_TEST_SCENARIOS: TestToastScenario[] = [
  {
    name: 'Multiple Quick Buys',
    description: 'User rapidly buys multiple tokens in SearchScreen',
    actions: [
      { delay: 0, message: 'Successfully bought SOL with 0.1 SOL', isSuccess: true },
      { delay: 500, message: 'Successfully bought BTC with 0.2 SOL', isSuccess: true },
      { delay: 800, message: 'Successfully bought ETH with 0.15 SOL', isSuccess: true },
    ],
  },
  {
    name: 'Quick Buy + Position Close',
    description: 'User buys token while simultaneously closing a perp position',
    actions: [
      { delay: 0, message: 'Successfully bought WIF with 0.5 SOL', isSuccess: true },
      { delay: 200, message: 'Closing long SOL-perp at ~$238.45', isSuccess: true, priority: 'high' },
    ],
  },
  {
    name: 'Error Recovery Scenario',
    description: 'Failed operations followed by successful retry',
    actions: [
      { delay: 0, message: 'Failed to buy TOKEN: Insufficient balance', isError: true, priority: 'high' },
      { delay: 1000, message: 'Successfully bought TOKEN with 0.1 SOL', isSuccess: true },
      { delay: 1200, message: 'BTC-Perp Long Order Placed', isSuccess: true },
    ],
  },
  {
    name: 'Position Management Burst',
    description: 'Multiple position operations in quick succession',
    actions: [
      { delay: 0, message: 'SOL-Perp Long Order Placed', isSuccess: true },
      { delay: 300, message: 'Stop Loss placed for your LONG SOL position', isSuccess: true },
      { delay: 600, message: 'Take Profit placed for your LONG SOL position', isSuccess: true },
      { delay: 900, message: 'BTC-Perp Short Order Placed', isSuccess: true },
    ],
  },
  {
    name: 'High Priority Mixed',
    description: 'Mix of high priority errors and normal success messages',
    actions: [
      { delay: 0, message: 'Successfully bought BONK with 0.05 SOL', isSuccess: true, priority: 'normal' },
      { delay: 200, message: 'Failed to close position: Network error', isError: true, priority: 'high' },
      { delay: 400, message: 'Deposit successful: 1.5 SOL added', isSuccess: true, priority: 'normal' },
      { delay: 600, message: 'Position liquidated: SOL-Perp', isError: true, priority: 'high' },
    ],
  },
];

/**
 * Execute a test scenario with proper timing
 */
export const runToastTestScenario = async (
  scenario: TestToastScenario,
  addToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string, priority?: 'high' | 'normal' | 'low') => string
): Promise<void> => {
  console.log(`🧪 Running toast test scenario: ${scenario.name}`);
  console.log(`📝 Description: ${scenario.description}`);

  const startTime = Date.now();

  for (const action of scenario.actions) {
    // Wait for the specified delay
    if (action.delay > 0) {
      await new Promise(resolve => setTimeout(resolve, action.delay));
    }

    const elapsedTime = Date.now() - startTime;
    console.log(`⏱️ [${elapsedTime}ms] Triggering toast: ${action.message}`);

    // Trigger the toast
    addToast(
      action.message,
      action.isError,
      action.isSuccess,
      action.marketLogo,
      action.priority
    );
  }

  console.log(`✅ Completed scenario: ${scenario.name}`);
};

/**
 * Run all test scenarios with delays between them
 */
export const runAllToastTestScenarios = async (
  addToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string, priority?: 'high' | 'normal' | 'low') => string,
  delayBetweenScenarios: number = 8000
): Promise<void> => {
  console.log('🚀 Starting comprehensive toast test suite...');

  for (let i = 0; i < TOAST_TEST_SCENARIOS.length; i++) {
    const scenario = TOAST_TEST_SCENARIOS[i];
    
    console.log(`\n🎬 Scenario ${i + 1}/${TOAST_TEST_SCENARIOS.length}: ${scenario.name}`);
    await runToastTestScenario(scenario, addToast);

    // Wait between scenarios (except for the last one)
    if (i < TOAST_TEST_SCENARIOS.length - 1) {
      console.log(`⏳ Waiting ${delayBetweenScenarios}ms before next scenario...`);
      await new Promise(resolve => setTimeout(resolve, delayBetweenScenarios));
    }
  }

  console.log('\n🎉 All toast test scenarios completed!');
};

/**
 * Quick test for debugging - simulates the most common concurrent scenario
 */
export const quickToastTest = (
  addToast: (message: string, isError?: boolean, isSuccess?: boolean, marketLogo?: string, priority?: 'high' | 'normal' | 'low') => string
): void => {
  console.log('⚡ Running quick toast test...');
  
  // Simulate quick buy + position close (most common concurrent scenario)
  addToast('Successfully bought SOL with 0.1 SOL', false, true);
  
  setTimeout(() => {
    addToast('Closing long BTC-perp at ~$98,450', false, true, undefined, 'high');
  }, 300);
  
  setTimeout(() => {
    addToast('ETH-Perp Long Order Placed', false, true);
  }, 600);
  
  console.log('✅ Quick toast test triggered');
};
