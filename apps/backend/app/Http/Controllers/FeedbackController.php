<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class FeedbackController extends Controller
{
    public function index()
    {
        return response()->json(\App\Models\CustomerFeedback::with('tenant')->get());
    }

    public function store(Request $request)
    {
        $feedback = \App\Models\CustomerFeedback::create($request->all());
        return response()->json($feedback, 201);
    }

    public function show($id)
    {
        return response()->json(\App\Models\CustomerFeedback::findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $feedback = \App\Models\CustomerFeedback::findOrFail($id);
        $feedback->update($request->all());
        return response()->json($feedback);
    }

    public function destroy($id)
    {
        \App\Models\CustomerFeedback::findOrFail($id)->delete();
        return response()->json(null, 204);
    }
}
