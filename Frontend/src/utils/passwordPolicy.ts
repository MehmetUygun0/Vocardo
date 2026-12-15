const PASSWORD_MINIMUM_LENGTH = 8;
const PASSWORD_MAXIMUM_LENGTH = 128;

type PasswordRequirement = {
  key: string;
  label: string;
  isMet: boolean;
};

function isUpperCaseLetter(character: string) {
  return character.toUpperCase() === character && character.toLowerCase() !== character;
}

function isLowerCaseLetter(character: string) {
  return character.toLowerCase() === character && character.toUpperCase() !== character;
}

function isSpecialCharacter(character: string) {
  return (
    character.toUpperCase() === character.toLowerCase() &&
    !/\d/.test(character) &&
    !/\s/.test(character)
  );
}

export function getPasswordRequirements(password: string): PasswordRequirement[] {
  const characters = Array.from(password);

  return [
    {
      key: 'minimum-length',
      label: `En az ${PASSWORD_MINIMUM_LENGTH} karakter`,
      isMet: password.length >= PASSWORD_MINIMUM_LENGTH,
    },
    {
      key: 'maximum-length',
      label: `En fazla ${PASSWORD_MAXIMUM_LENGTH} karakter`,
      isMet: password.length > 0 && password.length <= PASSWORD_MAXIMUM_LENGTH,
    },
    {
      key: 'uppercase',
      label: 'En az bir büyük harf',
      isMet: characters.some(isUpperCaseLetter),
    },
    {
      key: 'lowercase',
      label: 'En az bir küçük harf',
      isMet: characters.some(isLowerCaseLetter),
    },
    {
      key: 'digit',
      label: 'En az bir rakam',
      isMet: characters.some((character) => /\d/.test(character)),
    },
    {
      key: 'special',
      label: 'En az bir özel karakter',
      isMet: characters.some(isSpecialCharacter),
    },
    {
      key: 'no-whitespace',
      label: 'Boşluk içermez',
      isMet: password.length > 0 && !characters.some((character) => /\s/.test(character)),
    },
  ];
}

export function isPasswordValid(password: string) {
  return getPasswordRequirements(password).every((requirement) => requirement.isMet);
}

export const PASSWORD_REQUIREMENTS_ERROR =
  'Şifre 8-128 karakter olmalı; en az bir büyük harf, bir küçük harf, bir rakam ve bir özel karakter içermeli, boşluk içermemelidir.';
