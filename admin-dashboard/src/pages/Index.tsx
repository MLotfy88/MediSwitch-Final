import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const Index = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // Redirect to dashboard after authentication
    navigate("/dashboard");
  }, [navigate]);

  return null;
};

export default Index;
