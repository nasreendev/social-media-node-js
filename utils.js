function formatFirestoreTimestamp(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== 'function') return "";

  const date = timestamp.toDate(); 
  const options = {
    hour: 'numeric',
    minute: 'numeric',
    hour12: true,
  };
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

module.exports = {
  formatFirestoreTimestamp,
}
