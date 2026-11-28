import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';

import { messageErreur } from '../utils/format';

// Charge une ressource de l'API : const { data, loading, error, reload } = useApi('/api/...')
const useApi = (url, initial = null) => {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(() => {
    if (!url) return Promise.resolve();
    setLoading(true);
    setError('');
    return axios
      .get(url)
      .then((response) => setData(response.data))
      .catch((err) => setError(messageErreur(err)))
      .finally(() => setLoading(false));
  }, [url]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, setData, loading, error, reload };
};

export default useApi;
