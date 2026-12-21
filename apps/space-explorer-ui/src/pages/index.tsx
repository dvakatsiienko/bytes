import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { Cart } from './Cart';
import { Launch } from './Launch';
import { Launches } from './Launches';
import { Login } from './Login';
import { Profile } from './Profile';
import { Layout } from '@/components';
import * as gql from '@/graphql';

const ProtectedRoute = (props: ProtectedRouteProps) => {
  const { data } = useQuery(gql.IsUserLoggedInDocument);

  if (!data?.isLoggedIn) {
    return <Navigate replace to = '/login' />;
  }

  return props.children;
};

export const Pages = () => {
  const { data } = useQuery(gql.IsUserLoggedInDocument);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.pathname === '/') {
      navigate(data?.isLoggedIn ? '/launches' : '/login', { replace: true });
    }
  }, [ data?.isLoggedIn, location.pathname, navigate ]);

  return (
    <Routes>
      <Route element = { <Layout /> } path = '/'>
        <Route
          path = 'launches'
          element = {
            <ProtectedRoute>
              <Launches />
            </ProtectedRoute>
          }
        />
        <Route
          path = 'launches/:launchId'
          element = {
            <ProtectedRoute>
              <Launch />
            </ProtectedRoute>
          }
        />
        <Route
          path = 'cart'
          element = {
            <ProtectedRoute>
              <Cart />
            </ProtectedRoute>
          }
        />
        <Route
          path = 'profile'
          element = {
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />

        <Route
          path = '*'
          element = {
            <Navigate replace to = { data?.isLoggedIn ? '/launches' : '/login' } />
          }
        />
      </Route>

      <Route element = { <Login /> } path = 'login' />
    </Routes>
  );
};

interface ProtectedRouteProps {
  children: React.ReactElement;
}
