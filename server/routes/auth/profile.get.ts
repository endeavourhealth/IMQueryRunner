export default defineEventHandler(event => {
  const { url } = useRuntimeConfig(event).casdoor;
  return sendRedirect(event, `${url}/account`);
});
