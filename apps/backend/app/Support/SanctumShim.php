<?php

namespace Laravel\Sanctum;

if (!trait_exists(HasApiTokens::class)) {
    trait HasApiTokens
    {
        public function tokens()
        {
            return $this->hasMany(\Illuminate\Database\Eloquent\Model::class);
        }

        public function createToken(string $name, array $abilities = ['*'], ?\DateTimeInterface $expiresAt = null)
        {
            return new class {
                public string $plainTextToken = 'sanctum_mock_token';
            };
        }
    }
}
