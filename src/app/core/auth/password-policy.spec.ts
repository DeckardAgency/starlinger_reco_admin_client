import { passwordPolicyError, PASSWORD_MIN_LENGTH, PASSWORD_POLICY_MESSAGE } from './password-policy';

describe('passwordPolicyError', () => {
  it('accepts 8+ characters with upper, lower and digit', () => {
    expect(passwordPolicyError('Abcdefg1')).toBe('');
    expect(passwordPolicyError('Str0ng-Passphrase!')).toBe('');
  });

  it('rejects passwords that break a rule', () => {
    for (const bad of ['', 'Abcde1', 'abcdefg1', 'ABCDEFG1', 'Abcdefgh', 'lowercase123!']) {
      expect(passwordPolicyError(bad)).withContext(bad).toBe(PASSWORD_POLICY_MESSAGE);
    }
  });

  it('applies the length limit at exactly eight characters', () => {
    expect(passwordPolicyError('Abcdef1')).toBe(PASSWORD_POLICY_MESSAGE);
    expect(passwordPolicyError('Abcdefg1')).toBe('');
    expect(PASSWORD_MIN_LENGTH).toBe(8);
  });

  it('states every rule in the message shown to the user', () => {
    expect(PASSWORD_POLICY_MESSAGE).toBe(
      'Password must be at least 8 characters and contain an uppercase letter, a lowercase letter and a digit'
    );
  });

  it('does not require a special character and accepts spaces', () => {
    expect(passwordPolicyError('Correct Horse 1')).toBe('');
  });

  it('rejects the shared test password, which has no uppercase letter', () => {
    expect(passwordPolicyError('recouser123!')).toBe(PASSWORD_POLICY_MESSAGE);
  });
});
