let version = 0;
export const privateSessionVersion = () => version;
export const advancePrivateSession = () => {
  version++;
};
